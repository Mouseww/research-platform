package api

import (
	"encoding/json"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/datatypes"
	"gorm.io/gorm"
)

type ExperimentsHandler struct {
	db *gorm.DB
}

func NewExperimentsHandler(db *gorm.DB) *ExperimentsHandler {
	return &ExperimentsHandler{db: db}
}

// Experiment 数据模型
type Experiment struct {
	ID          uuid.UUID       `json:"id" gorm:"type:uuid;primary_key;default:gen_random_uuid()"`
	ProjectID   uuid.UUID       `json:"project_id" gorm:"type:uuid;not null;index"`
	CreatorID   uuid.UUID       `json:"creator_id" gorm:"column:creator_id;type:uuid;not null;index"`
	Name        string          `json:"name" gorm:"type:text;not null"`
	Description string          `json:"description" gorm:"type:text"`
	Status      string          `json:"status" gorm:"type:text;default:'draft'"` // draft, running, completed, failed
	Parameters  datatypes.JSON  `json:"parameters" gorm:"type:jsonb"`
	Results     datatypes.JSON  `json:"results" gorm:"type:jsonb"`
	Metadata    datatypes.JSON  `json:"metadata" gorm:"type:jsonb"`
	StartedAt   *time.Time      `json:"started_at,omitempty"`
	CompletedAt *time.Time      `json:"completed_at,omitempty"`
	CreatedAt   time.Time       `json:"created_at"`
	UpdatedAt   time.Time       `json:"updated_at"`
	DeletedAt   *time.Time      `json:"deleted_at,omitempty" gorm:"index"`
}

// ListExperiments 获取实验列表
func (h *ExperimentsHandler) ListExperiments(c *gin.Context) {
	userID, ok := c.Get("user_id")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "User ID not found in context"})
		return
	}
	projectID := c.Query("project_id")

	query := h.db.Where("creator_id = ?", userID)
	if projectID != "" {
		query = query.Where("project_id = ?", projectID)
	}

	var experiments []Experiment
	if err := query.Order("created_at DESC").Find(&experiments).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to list experiments"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"experiments": experiments,
		"total":       len(experiments),
	})
}

// CreateExperiment 创建实验
func (h *ExperimentsHandler) CreateExperiment(c *gin.Context) {
	userID, ok := c.Get("user_id")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "User ID not found in context"})
		return
	}

	var req struct {
		ProjectID   string                 `json:"project_id" binding:"required"`
		Name        string                 `json:"name" binding:"required"`
		Description string                 `json:"description"`
		Parameters  map[string]interface{} `json:"parameters"`
	}

	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	pid, err := uuid.Parse(req.ProjectID)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid project ID"})
		return
	}

	// 序列化 parameters 为 JSON
	var parametersJSON datatypes.JSON
	if req.Parameters != nil {
		paramsBytes, _ := json.Marshal(req.Parameters)
		parametersJSON = datatypes.JSON(paramsBytes)
	} else {
		parametersJSON = datatypes.JSON([]byte("{}"))
	}

	experiment := Experiment{
		CreatorID:   userID.(uuid.UUID),
		ProjectID:   pid,
		Name:        req.Name,
		Description: req.Description,
		Status:      "draft",
		Parameters:  parametersJSON,
		Results:     datatypes.JSON([]byte("{}")),
		Metadata:    datatypes.JSON([]byte("{}")),
	}

	if err := h.db.Create(&experiment).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create experiment"})
		return
	}

	c.JSON(http.StatusCreated, experiment)
}

// GetExperiment 获取实验详情
func (h *ExperimentsHandler) GetExperiment(c *gin.Context) {
	experimentID := c.Param("id")
	userID, ok := c.Get("user_id")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "User ID not found in context"})
		return
	}

	var experiment Experiment
	if err := h.db.Where("id = ? AND creator_id = ?", experimentID, userID).First(&experiment).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			c.JSON(http.StatusNotFound, gin.H{"error": "Experiment not found"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to get experiment"})
		return
	}

	c.JSON(http.StatusOK, experiment)
}

// UpdateExperiment 更新实验
func (h *ExperimentsHandler) UpdateExperiment(c *gin.Context) {
	experimentID := c.Param("id")
	userID, ok := c.Get("user_id")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "User ID not found in context"})
		return
	}

	var req struct {
		Name        *string                 `json:"name"`
		Description *string                 `json:"description"`
		Status      *string                 `json:"status"`
		Parameters  *map[string]interface{} `json:"parameters"`
		Results     *map[string]interface{} `json:"results"`
	}

	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	var experiment Experiment
	if err := h.db.Where("id = ? AND creator_id = ?", experimentID, userID).First(&experiment).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			c.JSON(http.StatusNotFound, gin.H{"error": "Experiment not found"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to get experiment"})
		return
	}

	// 更新字段
	updates := make(map[string]interface{})
	if req.Name != nil {
		updates["name"] = *req.Name
	}
	if req.Description != nil {
		updates["description"] = *req.Description
	}
	if req.Status != nil {
		updates["status"] = *req.Status
		// 更新时间戳
		if *req.Status == "running" && experiment.StartedAt == nil {
			now := time.Now()
			updates["started_at"] = &now
		}
		if *req.Status == "completed" || *req.Status == "failed" {
			now := time.Now()
			updates["completed_at"] = &now
		}
	}
	if req.Parameters != nil {
		paramsBytes, _ := json.Marshal(*req.Parameters)
		updates["parameters"] = datatypes.JSON(paramsBytes)
	}
	if req.Results != nil {
		resultsBytes, _ := json.Marshal(*req.Results)
		updates["results"] = datatypes.JSON(resultsBytes)
	}

	if err := h.db.Model(&experiment).Updates(updates).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to update experiment"})
		return
	}

	// 重新加载
	if err := h.db.First(&experiment, "id = ?", experimentID).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to reload experiment"})
		return
	}

	c.JSON(http.StatusOK, experiment)
}

// DeleteExperiment 删除实验
func (h *ExperimentsHandler) DeleteExperiment(c *gin.Context) {
	experimentID := c.Param("id")
	userID, ok := c.Get("user_id")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "User ID not found in context"})
		return
	}

	var experiment Experiment
	if err := h.db.Where("id = ? AND creator_id = ?", experimentID, userID).First(&experiment).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			c.JSON(http.StatusNotFound, gin.H{"error": "Experiment not found"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to get experiment"})
		return
	}

	if err := h.db.Delete(&experiment).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to delete experiment"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "Experiment deleted successfully"})
}

// RegisterRoutes 注册路由
func (h *ExperimentsHandler) RegisterRoutes(rg *gin.RouterGroup) {
	rg.GET("", h.ListExperiments)
	rg.POST("", h.CreateExperiment)
	rg.GET("/:id", h.GetExperiment)
	rg.PUT("/:id", h.UpdateExperiment)
	rg.PATCH("/:id", h.UpdateExperiment)
	rg.DELETE("/:id", h.DeleteExperiment)
}
