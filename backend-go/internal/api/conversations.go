package api

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"research-platform/backend/internal/models"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type ConversationsHandler struct {
	db        *gorm.DB
	jwtSecret string
}

func NewConversationsHandler(db *gorm.DB, jwtSecret string) *ConversationsHandler {
	return &ConversationsHandler{db: db, jwtSecret: jwtSecret}
}

// CreateConversationRequest 创建对话请求
type CreateConversationRequest struct {
	Title   string `json:"title" binding:"required"`
	AgentID string `json:"agent_id"`
}

// CreateMessageRequest 创建消息请求
type CreateMessageRequest struct {
	Role    string `json:"role" binding:"omitempty,oneof=user assistant system"` // 可选，默认 user
	Content string `json:"content" binding:"required"`
}

// ListConversations 获取用户的对话列表（分页，按创建时间倒序）
func (h *ConversationsHandler) ListConversations(c *gin.Context) {
	userID := c.MustGet("user_id").(uuid.UUID)

	// 分页参数
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 20
	}
	offset := (page - 1) * pageSize

	// 查询对话列表
	var conversations []models.Conversation
	query := h.db.Where("user_id = ?", userID).
		Order("created_at DESC").
		Offset(offset).
		Limit(pageSize)

	if err := query.Find(&conversations).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch conversations"})
		return
	}

	// 查询总数
	var total int64
	h.db.Model(&models.Conversation{}).Where("user_id = ?", userID).Count(&total)

	// 为每个对话获取最后一条消息
	for i := range conversations {
		var lastMessage models.Message
		if err := h.db.Where("conversation_id = ?", conversations[i].ID).
			Order("created_at DESC").
			First(&lastMessage).Error; err == nil {
			conversations[i].LastMessage = &lastMessage
		}

		// 获取消息数量
		var count int64
		h.db.Model(&models.Message{}).Where("conversation_id = ?", conversations[i].ID).Count(&count)
		conversations[i].MessageCount = count
	}

	c.JSON(http.StatusOK, gin.H{
		"data": conversations,
		"pagination": gin.H{
			"page":       page,
			"page_size":  pageSize,
			"total":      total,
			"total_page": (total + int64(pageSize) - 1) / int64(pageSize),
		},
	})
}

// CreateConversation 创建对话
func (h *ConversationsHandler) CreateConversation(c *gin.Context) {
	var req CreateConversationRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	userID := c.MustGet("user_id").(uuid.UUID)

	// 转换 agent_id
	var agentID *uuid.UUID
	if req.AgentID != "" {
		parsed, err := uuid.Parse(req.AgentID)
		if err == nil {
			agentID = &parsed
		}
	}

	// 创建对话
	conversation := models.Conversation{
		UserID:   userID,
		AgentID:  agentID,
		Title:    req.Title,
		Status:   "active",
		Metadata: "{}",
	}

	if err := h.db.Create(&conversation).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create conversation"})
		return
	}

	// 重新加载以获取关联数据
	if err := h.db.Preload("User.Tenant").First(&conversation, conversation.ID).Error; err != nil {
		// 创建成功但加载失败，仍返回创建的对话（不含关联数据）
		c.JSON(http.StatusCreated, conversation)
		return
	}

	c.JSON(http.StatusCreated, conversation)
}

// GetConversation 获取对话详情
func (h *ConversationsHandler) GetConversation(c *gin.Context) {
	conversationID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid conversation ID"})
		return
	}

	userID := c.MustGet("user_id").(uuid.UUID)

	var conversation models.Conversation
	if err := h.db.Where("id = ? AND user_id = ?", conversationID, userID).
		First(&conversation).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			c.JSON(http.StatusNotFound, gin.H{"error": "Conversation not found"})
		} else {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch conversation"})
		}
		return
	}

	// 获取消息数量
	var count int64
	h.db.Model(&models.Message{}).Where("conversation_id = ?", conversation.ID).Count(&count)
	conversation.MessageCount = count

	c.JSON(http.StatusOK, conversation)
}

// DeleteConversation 删除对话
func (h *ConversationsHandler) DeleteConversation(c *gin.Context) {
	conversationID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid conversation ID"})
		return
	}

	userID := c.MustGet("user_id").(uuid.UUID)

	// 检查对话是否属于该用户
	var conversation models.Conversation
	if err := h.db.Where("id = ? AND user_id = ?", conversationID, userID).
		First(&conversation).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			c.JSON(http.StatusNotFound, gin.H{"error": "Conversation not found"})
		} else {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch conversation"})
		}
		return
	}

	// 软删除对话
	if err := h.db.Delete(&conversation).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to delete conversation"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "Conversation deleted successfully"})
}

// ListMessages 获取对话的所有消息（分页，按创建时间正序）
func (h *ConversationsHandler) ListMessages(c *gin.Context) {
	conversationID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid conversation ID"})
		return
	}

	userID := c.MustGet("user_id").(uuid.UUID)

	// 验证对话是否属于该用户
	var conversation models.Conversation
	if err := h.db.Where("id = ? AND user_id = ?", conversationID, userID).
		First(&conversation).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			c.JSON(http.StatusNotFound, gin.H{"error": "Conversation not found"})
		} else {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch conversation"})
		}
		return
	}

	// 分页参数
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "50"))
	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 200 {
		pageSize = 50
	}
	offset := (page - 1) * pageSize

	// 查询消息列表（按创建时间正序）
	var messages []models.Message
	if err := h.db.Where("conversation_id = ?", conversationID).
		Order("created_at ASC").
		Offset(offset).
		Limit(pageSize).
		Find(&messages).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch messages"})
		return
	}

	// 查询总数
	var total int64
	h.db.Model(&models.Message{}).Where("conversation_id = ?", conversationID).Count(&total)

	c.JSON(http.StatusOK, gin.H{
		"data": messages,
		"pagination": gin.H{
			"page":       page,
			"page_size":  pageSize,
			"total":      total,
			"total_page": (total + int64(pageSize) - 1) / int64(pageSize),
		},
	})
}

// CreateMessage 添加消息
func (h *ConversationsHandler) CreateMessage(c *gin.Context) {
	conversationID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid conversation ID"})
		return
	}

	userID := c.MustGet("user_id").(uuid.UUID)

	// 验证对话是否属于该用户
	var conversation models.Conversation
	if err := h.db.Where("id = ? AND user_id = ?", conversationID, userID).
		First(&conversation).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			c.JSON(http.StatusNotFound, gin.H{"error": "Conversation not found"})
		} else {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch conversation"})
		}
		return
	}

	var req CreateMessageRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// 默认 role 为 user
	if req.Role == "" {
		req.Role = "user"
	}

	// 创建消息
	message := models.Message{
		ConversationID: conversationID,
		Role:           req.Role,
		Content:        req.Content,
		Metadata:       "{}",
	}

	if err := h.db.Create(&message).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create message"})
		return
	}

	// 更新对话的 updated_at
	h.db.Model(&conversation).Update("updated_at", message.CreatedAt)

	// 如果是用户消息，调用 Agent Runtime 生成 AI 回复
	if req.Role == "user" {
		aiResponse, err := h.generateAIResponse(conversationID, req.Content)
		if err != nil {
			// 记录错误但不阻塞用户消息保存
			fmt.Printf("[ERROR] Failed to generate AI response: %v\n", err)
			c.JSON(http.StatusCreated, message)
			return
		}

		// 保存 AI 回复
		aiMessage := models.Message{
			ConversationID: conversationID,
			Role:           "assistant",
			Content:        aiResponse,
			Metadata:       "{}",
		}
		if err := h.db.Create(&aiMessage).Error; err != nil {
			// AI 消息保存失败，但用户消息已保存
			c.JSON(http.StatusCreated, message)
			return
		}

		// 返回 AI 消息
		c.JSON(http.StatusCreated, aiMessage)
		return
	}

	c.JSON(http.StatusCreated, message)
}

// RegisterRoutes 注册路由
func (h *ConversationsHandler) RegisterRoutes(rg *gin.RouterGroup) {
	// Note: JWT auth middleware should be applied at router level in main.go
	conversations := rg.Group("/conversations")
	{
		conversations.GET("", h.ListConversations)
		conversations.POST("", h.CreateConversation)
		conversations.GET("/:id", h.GetConversation)
		conversations.DELETE("/:id", h.DeleteConversation)
		conversations.GET("/:id/messages", h.ListMessages)
		conversations.POST("/:id/messages", h.CreateMessage)
	}
}

// generateAIResponse 调用 Agent Runtime 生成 AI 回复
func (h *ConversationsHandler) generateAIResponse(conversationID uuid.UUID, userMessage string) (string, error) {
	// 1. 获取对话关联的 Agent 配置（包含 Provider）
	var conversation models.Conversation
	if err := h.db.Preload("Agent.Provider").First(&conversation, conversationID).Error; err != nil {
		return "", fmt.Errorf("failed to load conversation: %w", err)
	}

	// 2. 准备 Agent Runtime session 配置
	// 出口统一走本平台 LLM Gateway：http://backend:8000/v1
	// Runtime 只拿内部 key + 可选 provider_id/model，真实上游 key 不离开 backend
	agentID := "e76b1ef0-090b-488c-b22a-2ba466e605ae" // 兜底默认
	model := "claude-sonnet-4.5"
	systemPrompt := ""
	providerConfig := make(map[string]string)

	// 默认指向平台网关
	gatewayBase := os.Getenv("PLATFORM_LLM_BASE_URL")
	if gatewayBase == "" {
		gatewayBase = "http://backend:8000/v1"
	}
	gatewayKey := os.Getenv("LLM_GATEWAY_KEY")
	if gatewayKey == "" {
		gatewayKey = os.Getenv("JWT_SECRET")
	}

	providerConfig["provider_type"] = "openai" // OpenAI-compatible gateway
	providerConfig["base_url"] = gatewayBase
	providerConfig["api_key"] = gatewayKey

	if conversation.Agent != nil {
		agentID = conversation.Agent.ID.String()
		if conversation.Agent.Model != "" {
			model = conversation.Agent.Model
		}
		systemPrompt = conversation.Agent.SystemPrompt

		// 可选：指定上游 provider_id，网关按此路由
		if conversation.Agent.ProviderID != nil {
			providerConfig["provider_id"] = conversation.Agent.ProviderID.String()
		}
	}

	// 4. Agent Runtime 地址
	runtimeURL := os.Getenv("OPENSCIENCE_URL")
	if runtimeURL == "" {
		runtimeURL = "http://agent-runtime:3001"
	}
	sessionsURL := runtimeURL + "/api/sessions"

	// 所有平台智能体统一走 OpenScience；OpenScience 再走本平台 LLM 网关
	agentType := "research"
	if conversation.Agent != nil && conversation.Agent.Type != "" {
		agentType = conversation.Agent.Type
	}

	// 5. 创建 session（强制 openscience 引擎 + 平台网关 provider）
	createBody := map[string]interface{}{
		"agent_id":   agentID,
		"user_id":    conversationID.String(),
		"project_id": conversationID.String(),
		"config": map[string]interface{}{
			// Runtime 侧 type 固定 openscience（引擎），openscience_agent 传领域 agent
			"type":              "openscience",
			"openscience_agent": agentType, // research|biology|physics|ml|general
			"model":             model,
			"system_prompt":     systemPrompt,
			"provider":          providerConfig,
			// bare=false 使用完整 OpenScience 工具；可用 OPENSCIENCE_BARE=1 加速
			"bare": os.Getenv("OPENSCIENCE_BARE") == "1",
		},
	}

	// 注入 Agent 绑定的 OpenScience skills
	if conversation.Agent != nil {
		if skills := normalizeAgentSkills(conversation.Agent.Skills); len(skills) > 0 {
			if cfg, ok := createBody["config"].(map[string]interface{}); ok {
				cfg["skills"] = skills
			}
		}
	}

	createJSON, _ := json.Marshal(createBody)

	createResp, err := http.Post(
		sessionsURL,
		"application/json",
		bytes.NewReader(createJSON),
	)
	if err != nil {
		return "", fmt.Errorf("failed to create session: %w", err)
	}
	defer createResp.Body.Close()

	if createResp.StatusCode != http.StatusOK && createResp.StatusCode != http.StatusCreated {
		body, _ := io.ReadAll(createResp.Body)
		return "", fmt.Errorf("failed to create session (status %d): %s", createResp.StatusCode, string(body))
	}

	// 解析 session ID
	var sessionResp struct {
		SessionID string `json:"session_id"`
	}
	if err := json.NewDecoder(createResp.Body).Decode(&sessionResp); err != nil {
		return "", fmt.Errorf("failed to parse session response: %w", err)
	}
	if sessionResp.SessionID == "" {
		return "", fmt.Errorf("empty session_id from agent runtime")
	}

	// 发送消息到 Agent Runtime
	reqBody := map[string]string{"message": userMessage}
	jsonBody, _ := json.Marshal(reqBody)

	resp, err := http.Post(
		fmt.Sprintf("%s/%s/messages", sessionsURL, sessionResp.SessionID),
		"application/json",
		bytes.NewReader(jsonBody),
	)
	if err != nil {
		return "", fmt.Errorf("failed to call agent runtime: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK && resp.StatusCode != http.StatusCreated {
		body, _ := io.ReadAll(resp.Body)
		return "", fmt.Errorf("agent runtime returned status %d: %s", resp.StatusCode, string(body))
	}

	// 解析响应（兼容 content / output 字段）
	var result struct {
		Content string `json:"content"`
		Output  string `json:"output"`
		Role    string `json:"role"`
		Error   string `json:"error"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
		return "", fmt.Errorf("failed to parse response: %w", err)
	}

	content := result.Content
	if content == "" {
		content = result.Output
	}
	if content == "" && result.Error != "" {
		return "", fmt.Errorf("agent runtime error: %s", result.Error)
	}
	if content == "" {
		return "", fmt.Errorf("empty AI response from agent runtime")
	}

	return content, nil
}


// normalizeAgentSkills converts agents.skills JSONB (array or map) to []string
func normalizeAgentSkills(raw models.JSONB) []string {
	if len(raw) == 0 {
		return nil
	}
	// try array
	var arr []string
	if err := json.Unmarshal(raw, &arr); err == nil {
		out := make([]string, 0, len(arr))
		for _, s := range arr {
			if s == "" {
				continue
			}
			// skip numeric keys that leaked from object-index serialization
			if len(s) > 0 && s[0] >= '0' && s[0] <= '9' {
				// keep real skill names that start with digit? rare; skip pure digits
				allDigit := true
				for i := 0; i < len(s); i++ {
					if s[i] < '0' || s[i] > '9' {
						allDigit = false
						break
					}
				}
				if allDigit {
					continue
				}
			}
			out = append(out, s)
		}
		return out
	}
	// try object map {name: true}
	var obj map[string]interface{}
	if err := json.Unmarshal(raw, &obj); err == nil {
		out := make([]string, 0, len(obj))
		for k, v := range obj {
			// skip pure numeric keys
			allDigit := true
			for i := 0; i < len(k); i++ {
				if k[i] < '0' || k[i] > '9' {
					allDigit = false
					break
				}
			}
			if allDigit {
				continue
			}
			switch vv := v.(type) {
			case bool:
				if !vv {
					continue
				}
			case float64:
				if vv == 0 {
					continue
				}
			case string:
				if vv == "false" || vv == "0" {
					continue
				}
			}
			out = append(out, k)
		}
		return out
	}
	return nil
}
