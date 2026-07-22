package api

import (
	"encoding/json"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"

	"research-platform/backend/internal/models"
)

// toJSONB converts a map to JSONB type
func toJSONB(v interface{}) models.JSONB {
	if v == nil {
		return models.JSONB("{}")
	}
	b, err := json.Marshal(v)
	if err != nil {
		return models.JSONB("{}")
	}
	return models.JSONB(b)
}


// AgentsHandler handles agent-related API requests
type AgentsHandler struct {
	db *gorm.DB
}

// NewAgentsHandler creates a new agents handler
func NewAgentsHandler(db *gorm.DB) *AgentsHandler {
	return &AgentsHandler{db: db}
}

// ListAgents handles GET /api/v1/agents
func (h *AgentsHandler) ListAgents(c *gin.Context) {
	tenantID, exists := c.Get("tenant_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}

	// Parse query parameters
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	status := c.Query("status")
	agentType := c.Query("type")
	search := c.Query("search")

	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 20
	}

	offset := (page - 1) * pageSize

	// Build query
	query := h.db.Model(&models.Agent{}).Where("tenant_id = ?", tenantID)

	// Apply filters
	if status != "" {
		query = query.Where("status = ?", status)
	} else {
		// Default: exclude archived agents
		query = query.Where("status != ?", "archived")
	}

	if agentType != "" {
		query = query.Where("type = ?", agentType)
	}

	if search != "" {
		searchPattern := "%" + search + "%"
		query = query.Where("name ILIKE ? OR description ILIKE ?", searchPattern, searchPattern)
	}

	// Get total count
	var total int64
	if err := query.Count(&total).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to count agents"})
		return
	}

	// Get agents
	var agents []models.Agent
	if err := query.Order("created_at DESC").Limit(pageSize).Offset(offset).Find(&agents).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch agents"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"data": agents,
		"pagination": gin.H{
			"page":       page,
			"page_size":  pageSize,
			"total":      total,
			"total_pages": (total + int64(pageSize) - 1) / int64(pageSize),
		},
	})
}

// CreateAgent handles POST /api/v1/agents
func (h *AgentsHandler) CreateAgent(c *gin.Context) {
	tenantID, exists := c.Get("tenant_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}

	var req models.CreateAgentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Set defaults
	if req.Temperature == 0 {
		req.Temperature = 0.7
	}
	if req.MaxTokens == 0 {
		req.MaxTokens = 2000
	}
	if req.Tools == nil {
		req.Tools = make(map[string]interface{})
	}

	// Convert maps to JSONB
	toolsJSON, err := json.Marshal(req.Tools)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid tools format"})
		return
	}
	skillsJSON, err := normalizeSkillsPayload(req.Skills)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid skills format"})
		return
	}

	agent := models.Agent{
		TenantID:     tenantID.(uuid.UUID),
		Name:         req.Name,
		Type:         req.Type,
		Description:  req.Description,
		Icon:         req.Icon,
		Model:        req.Model,
		Temperature:  req.Temperature,
		MaxTokens:    req.MaxTokens,
		SystemPrompt: req.SystemPrompt,
		Tools:        models.JSONB(toolsJSON),
		Skills:       skillsJSON,
		Status:       "active",
	}

	if err := h.db.Create(&agent).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create agent"})
		return
	}

	c.JSON(http.StatusCreated, gin.H{"data": agent})
}

// GetAgent handles GET /api/v1/agents/:id
func (h *AgentsHandler) GetAgent(c *gin.Context) {
	tenantID, exists := c.Get("tenant_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}

	idStr := c.Param("id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid agent ID format"})
		return
	}

	var agent models.Agent
	if err := h.db.Where("id = ? AND tenant_id = ?", id, tenantID).First(&agent).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			c.JSON(http.StatusNotFound, gin.H{"error": "Agent not found"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch agent"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"data": agent, "success": true})
}

// UpdateAgent handles PUT /api/v1/agents/:id
func (h *AgentsHandler) UpdateAgent(c *gin.Context) {
	tenantID, exists := c.Get("tenant_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}

	idStr := c.Param("id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid agent ID format"})
		return
	}

	var req models.UpdateAgentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Check if agent exists and belongs to tenant
	var agent models.Agent
	if err := h.db.Where("id = ? AND tenant_id = ?", id, tenantID).First(&agent).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			c.JSON(http.StatusNotFound, gin.H{"error": "Agent not found"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch agent"})
		return
	}

	// Update fields
	updates := make(map[string]interface{})
	if req.Name != nil {
		updates["name"] = *req.Name
	}
	if req.Type != nil {
		updates["type"] = *req.Type
	}
	if req.Description != nil {
		updates["description"] = *req.Description
	}
	if req.Icon != nil {
		updates["icon"] = *req.Icon
	}
	if req.Model != nil {
		updates["model"] = *req.Model
	}
	if req.Temperature != nil {
		updates["temperature"] = *req.Temperature
	}
	if req.MaxTokens != nil {
		updates["max_tokens"] = *req.MaxTokens
	}
	if req.SystemPrompt != nil {
		updates["system_prompt"] = *req.SystemPrompt
	}
	if req.Tools != nil {
		toolsJSON, err := json.Marshal(*req.Tools)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid tools format"})
			return
		}
		updates["tools"] = models.JSONB(toolsJSON)
	}
	if req.Skills != nil {
		skillsJSON, err := normalizeSkillsPayload(*req.Skills)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid skills format"})
			return
		}
		updates["skills"] = skillsJSON
	}
	if req.Status != nil {
		updates["status"] = *req.Status
	}

	if len(updates) == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "No fields to update"})
		return
	}

	if err := h.db.Model(&agent).Updates(updates).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to update agent"})
		return
	}

	// Fetch updated agent
	if err := h.db.Where("id = ?", id).First(&agent).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch updated agent"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"data": agent})
}

// DeleteAgent handles DELETE /api/v1/agents/:id (soft delete)
func (h *AgentsHandler) DeleteAgent(c *gin.Context) {
	tenantID, exists := c.Get("tenant_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}

	idStr := c.Param("id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid agent ID format"})
		return
	}

	// Check if agent exists and belongs to tenant
	var agent models.Agent
	if err := h.db.Where("id = ? AND tenant_id = ?", id, tenantID).First(&agent).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			c.JSON(http.StatusNotFound, gin.H{"error": "Agent not found"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch agent"})
		return
	}

	// Soft delete: set status to 'archived'
	if err := h.db.Model(&agent).Update("status", "archived").Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to delete agent"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "Agent deleted successfully"})
}

// RegisterRoutes registers agent routes
func (h *AgentsHandler) RegisterRoutes(rg *gin.RouterGroup) {
	rg.GET("", h.ListAgents)
	rg.POST("", h.CreateAgent)
	rg.GET("/:id", h.GetAgent)
	rg.PUT("/:id", h.UpdateAgent)
	rg.DELETE("/:id", h.DeleteAgent)
}


// normalizeSkillsPayload accepts []string or {name:true} and returns JSON array bytes
func normalizeSkillsPayload(raw json.RawMessage) (models.JSONB, error) {
	if len(raw) == 0 || string(raw) == "null" {
		return models.JSONB([]byte("[]")), nil
	}
	// array
	var arr []string
	if err := json.Unmarshal(raw, &arr); err == nil {
		// filter empty / pure digits
		out := make([]string, 0, len(arr))
		for _, s := range arr {
			if s == "" {
				continue
			}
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
			out = append(out, s)
		}
		b, err := json.Marshal(out)
		return models.JSONB(b), err
	}
	// object map
	var obj map[string]interface{}
	if err := json.Unmarshal(raw, &obj); err != nil {
		return nil, err
	}
	out := make([]string, 0, len(obj))
	for k, v := range obj {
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
	b, err := json.Marshal(out)
	return models.JSONB(b), err
}
