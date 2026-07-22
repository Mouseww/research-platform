package api

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"os"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type AgentHandler struct {
	db *gorm.DB
}

func NewAgentHandler(db *gorm.DB) *AgentHandler {
	return &AgentHandler{db: db}
}

type ChatRequest struct {
	Message   string `json:"message" binding:"required"`
	SessionID string `json:"session_id"`
	ProjectID string `json:"project_id"` // 可选的项目 ID
}

type ChatResponse struct {
	MessageID string `json:"message_id"`
	Content   string `json:"content"`
	Tools     []Tool `json:"tools,omitempty"`
}

type Tool struct {
	Name   string `json:"name"`
	Status string `json:"status"`
	Output string `json:"output,omitempty"`
}

// POST /api/v1/agent/chat
func (h *AgentHandler) Chat(c *gin.Context) {
	var req ChatRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	userID := c.MustGet("user_id").(uuid.UUID)

	// 转发请求到 agent-runtime 服务
	agentRuntimeURL := os.Getenv("OPENSCIENCE_URL")
	if agentRuntimeURL == "" {
		agentRuntimeURL = "http://agent-runtime:3001"
	}

	// 如果没有提供 session_id，先创建一个新 session
	sessionID := req.SessionID
	if sessionID == "" {
		// 确定 project_id（优先使用请求中的，否则使用 default）
		projectID := req.ProjectID
		if projectID == "" {
			projectID = "default"
		}
		
		// 创建新 session
		createSessionPayload := map[string]interface{}{
			"user_id":    userID.String(),
			"agent_id":   "default",
			"project_id": projectID,
		}
		jsonData, _ := json.Marshal(createSessionPayload)
		resp, err := http.Post(agentRuntimeURL+"/api/sessions", "application/json", bytes.NewBuffer(jsonData))
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create session"})
			return
		}
		defer resp.Body.Close()

		body, _ := io.ReadAll(resp.Body)
		var sessionResp map[string]interface{}
		if err := json.Unmarshal(body, &sessionResp); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to parse session response"})
			return
		}
		sessionID = sessionResp["session_id"].(string)
	}

	// 发送消息到 session
	sendMessagePayload := map[string]interface{}{
		"message": req.Message,  // 修复：Agent Runtime 期望 "message" 字段，不是 "content"
	}
	jsonData, _ := json.Marshal(sendMessagePayload)
	resp, err := http.Post(agentRuntimeURL+"/api/sessions/"+sessionID+"/messages", "application/json", bytes.NewBuffer(jsonData))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to send message"})
		return
	}
	defer resp.Body.Close()

	body, _ := io.ReadAll(resp.Body)
	
	// 解析响应
	var messageResp map[string]interface{}
	if err := json.Unmarshal(body, &messageResp); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to parse message response"})
		return
	}

	// 返回标准格式
	c.JSON(http.StatusOK, gin.H{
		"message_id": messageResp["id"],
		"session_id": sessionID,
		"content": messageResp["content"],
		"role": messageResp["role"],
	})
}

// GET /api/v1/agent/sessions
func (h *AgentHandler) ListSessions(c *gin.Context) {
	userID := c.MustGet("user_id").(uuid.UUID)

	// 从 agent-runtime 获取用户的会话列表
	agentRuntimeURL := os.Getenv("AGENT_RUNTIME_URL")
	if agentRuntimeURL == "" {
		agentRuntimeURL = "http://localhost:3001"
	}

	resp, err := http.Get(agentRuntimeURL + "/api/users/" + userID.String() + "/sessions")
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch sessions from agent runtime"})
		return
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		c.JSON(resp.StatusCode, gin.H{"error": "Agent runtime returned error"})
		return
	}

	var runtimeResponse struct {
		Sessions []map[string]interface{} `json:"sessions"`
		Total    int                      `json:"total"`
	}

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to read response"})
		return
	}

	if err := json.Unmarshal(body, &runtimeResponse); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to parse response"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"sessions": runtimeResponse.Sessions,
		"total":    runtimeResponse.Total,
		"user_id":  userID,
	})
}
