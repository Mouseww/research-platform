package api

import (
	"encoding/json"
	"fmt"
	"net/http"
	"research-platform/backend/internal/crypto"
	"research-platform/backend/internal/models"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type ProvidersHandler struct {
	db *gorm.DB
}

func NewProvidersHandler(db *gorm.DB) *ProvidersHandler {
	return &ProvidersHandler{db: db}
}

// ListProviders - GET /api/v1/providers
func (h *ProvidersHandler) ListProviders(c *gin.Context) {
	tenantID, exists := c.Get("tenant_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Unauthorized",
		})
		return
	}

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

	var providers []models.Provider
	var total int64

	// 获取总数
	if err := h.db.Model(&models.Provider{}).Where("tenant_id = ?", tenantID).Count(&total).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   fmt.Sprintf("Failed to count providers: %v", err),
		})
		return
	}

	// 获取列表
	if err := h.db.Where("tenant_id = ?", tenantID).
		Offset(offset).
		Limit(pageSize).
		Order("created_at DESC").
		Find(&providers).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   fmt.Sprintf("Failed to fetch providers: %v", err),
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data": gin.H{
			"providers": providers,
			"pagination": gin.H{
				"page":       page,
				"page_size":  pageSize,
				"total":      total,
				"total_pages": (total + int64(pageSize) - 1) / int64(pageSize),
			},
		},
	})
}

// CreateProvider - POST /api/v1/providers
func (h *ProvidersHandler) CreateProvider(c *gin.Context) {
	tenantID, exists := c.Get("tenant_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Unauthorized",
		})
		return
	}

	var req struct {
		Name    string             `json:"name" binding:"required"`
		Type    models.ProviderType `json:"type" binding:"required"`
		APIKey  string             `json:"api_key" binding:"required"`
		BaseURL string             `json:"base_url"`
		Models  []string           `json:"models"`
		Enabled *bool              `json:"enabled"`
	}

	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   fmt.Sprintf("Invalid request: %v", err),
		})
		return
	}

	// 验证 provider type
	validTypes := map[models.ProviderType]bool{
		models.ProviderTypeOpenAI:    true,
		models.ProviderTypeAnthropic: true,
		models.ProviderTypeAzure:     true,
		models.ProviderTypeOllama:    true,
		models.ProviderTypeCustom:    true,
	}
	if !validTypes[req.Type] {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid provider type",
		})
		return
	}

	// 处理可用模型列表
	availableModels := models.StringArray{}
	if len(req.Models) > 0 {
		availableModels = req.Models
	}

	enabled := true
	if req.Enabled != nil {
		enabled = *req.Enabled
	}

	// 加密 API Key
	encryptedAPIKey, err := crypto.Encrypt(req.APIKey)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   fmt.Sprintf("Failed to encrypt API key: %v", err),
		})
		return
	}

	provider := models.Provider{
		TenantID:        tenantID.(uuid.UUID),
		Name:            req.Name,
		Type:            req.Type,
		APIKey:          encryptedAPIKey,
		BaseURL:         req.BaseURL,
		AvailableModels: availableModels,
		Enabled:         enabled,
	}

	if err := h.db.Create(&provider).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   fmt.Sprintf("Failed to create provider: %v", err),
		})
		return
	}

	c.JSON(http.StatusCreated, gin.H{
		"success": true,
		"data":    provider,
	})
}

// GetProvider - GET /api/v1/providers/:id
func (h *ProvidersHandler) GetProvider(c *gin.Context) {
	tenantID, exists := c.Get("tenant_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Unauthorized",
		})
		return
	}

	providerID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid provider ID",
		})
		return
	}

	var provider models.Provider
	if err := h.db.Where("id = ? AND tenant_id = ?", providerID, tenantID).First(&provider).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			c.JSON(http.StatusNotFound, gin.H{
				"success": false,
				"error":   "Provider not found",
			})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   fmt.Sprintf("Failed to fetch provider: %v", err),
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    provider,
	})
}

// UpdateProvider - PUT /api/v1/providers/:id
func (h *ProvidersHandler) UpdateProvider(c *gin.Context) {
	tenantID, exists := c.Get("tenant_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Unauthorized",
		})
		return
	}

	providerID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid provider ID",
		})
		return
	}

	var req struct {
		Name    *string            `json:"name"`
		Type    *models.ProviderType `json:"type"`
		APIKey  *string            `json:"api_key"`
		BaseURL *string            `json:"base_url"`
		Models  []string           `json:"models"`
		Enabled *bool              `json:"enabled"`
	}

	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   fmt.Sprintf("Invalid request: %v", err),
		})
		return
	}

	// 查找 provider
	var provider models.Provider
	if err := h.db.Where("id = ? AND tenant_id = ?", providerID, tenantID).First(&provider).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			c.JSON(http.StatusNotFound, gin.H{
				"success": false,
				"error":   "Provider not found",
			})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   fmt.Sprintf("Failed to fetch provider: %v", err),
		})
		return
	}

	// 更新字段
	updates := make(map[string]interface{})
	if req.Name != nil {
		updates["name"] = *req.Name
	}
	if req.Type != nil {
		updates["type"] = *req.Type
	}
	if req.APIKey != nil {
		// 加密 API Key
		encryptedAPIKey, err := crypto.Encrypt(*req.APIKey)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{
				"success": false,
				"error":   fmt.Sprintf("Failed to encrypt API key: %v", err),
			})
			return
		}
		updates["api_key"] = encryptedAPIKey
	}
	if req.BaseURL != nil {
		updates["base_url"] = *req.BaseURL
	}
	if req.Models != nil {
		modelsBytes, err := json.Marshal(req.Models)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{
				"success": false,
				"error":   fmt.Sprintf("Failed to serialize models: %v", err),
			})
			return
		}
		updates["models"] = string(modelsBytes)
	}
	if req.Enabled != nil {
		updates["enabled"] = *req.Enabled
	}

	if err := h.db.Model(&provider).Updates(updates).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   fmt.Sprintf("Failed to update provider: %v", err),
		})
		return
	}

	// 重新加载
	if err := h.db.First(&provider, providerID).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   fmt.Sprintf("Failed to reload provider: %v", err),
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    provider,
	})
}

// DeleteProvider - DELETE /api/v1/providers/:id
func (h *ProvidersHandler) DeleteProvider(c *gin.Context) {
	tenantID, exists := c.Get("tenant_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Unauthorized",
		})
		return
	}

	providerID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid provider ID",
		})
		return
	}

	// 软删除
	result := h.db.Where("id = ? AND tenant_id = ?", providerID, tenantID).Delete(&models.Provider{})
	if result.Error != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   fmt.Sprintf("Failed to delete provider: %v", result.Error),
		})
		return
	}

	if result.RowsAffected == 0 {
		c.JSON(http.StatusNotFound, gin.H{
			"success": false,
			"error":   "Provider not found",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    gin.H{"message": "Provider deleted successfully"},
	})
}

// TestProvider - POST /api/v1/providers/:id/test
func (h *ProvidersHandler) TestProvider(c *gin.Context) {
	tenantID, exists := c.Get("tenant_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Unauthorized",
		})
		return
	}

	providerID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid provider ID",
		})
		return
	}

	var provider models.Provider
	if err := h.db.Where("id = ? AND tenant_id = ?", providerID, tenantID).First(&provider).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			c.JSON(http.StatusNotFound, gin.H{
				"success": false,
				"error":   "Provider not found",
			})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   fmt.Sprintf("Failed to fetch provider: %v", err),
		})
		return
	}

	// 测试连接
	if err := testProviderConnection(provider); err != nil {
		c.JSON(http.StatusOK, gin.H{
			"success": false,
			"data": gin.H{
				"connected": false,
				"error":     err.Error(),
			},
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data": gin.H{
			"connected": true,
			"message":   "Connection successful",
		},
	})
}

// FetchModels - POST /api/v1/providers/fetch-models
func (h *ProvidersHandler) FetchModels(c *gin.Context) {
	tenantID, exists := c.Get("tenant_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Unauthorized",
		})
		return
	}

	var req struct {
		Type    models.ProviderType `json:"type" binding:"required"`
		APIKey  string             `json:"api_key" binding:"required"`
		BaseURL string             `json:"base_url"`
	}

	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   fmt.Sprintf("Invalid request: %v", err),
		})
		return
	}

	// 创建临时 provider 用于测试
	tempProvider := models.Provider{
		TenantID: tenantID.(uuid.UUID),
		Type:     req.Type,
		APIKey:   req.APIKey,
		BaseURL:  req.BaseURL,
	}

	// 拉取模型列表
	models, err := fetchModelsFromProvider(tempProvider)
	if err != nil {
		c.JSON(http.StatusOK, gin.H{
			"success": false,
			"error":   fmt.Sprintf("Failed to fetch models: %v", err),
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data": gin.H{
			"models": models,
		},
	})
}

// SyncProviderModels - POST /api/v1/providers/:id/sync-models
// 拉取并保存模型到指定 Provider
func (h *ProvidersHandler) SyncProviderModels(c *gin.Context) {
	tenantID, exists := c.Get("tenant_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Unauthorized",
		})
		return
	}

	providerID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Invalid provider ID",
		})
		return
	}

	// 获取 Provider
	var provider models.Provider
	if err := h.db.Where("id = ? AND tenant_id = ?", providerID, tenantID).First(&provider).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{
			"success": false,
			"error":   "Provider not found",
		})
		return
	}

	// 拉取模型列表
	modelIDs, err := fetchModelsFromProvider(provider)
	if err != nil {
		c.JSON(http.StatusOK, gin.H{
			"success": false,
			"error":   fmt.Sprintf("Failed to fetch models: %v", err),
		})
		return
	}

	// 更新 Provider 的 available_models 字段
	provider.AvailableModels = models.StringArray(modelIDs)
	if err := h.db.Save(&provider).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   fmt.Sprintf("Failed to save models: %v", err),
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data": gin.H{
			"models": modelIDs,
			"count":  len(modelIDs),
		},
	})
}

// RegisterRoutes 注册路由
func (h *ProvidersHandler) RegisterRoutes(rg *gin.RouterGroup) {
	rg.GET("", h.ListProviders)
	rg.POST("", h.CreateProvider)
	rg.POST("/fetch-models", h.FetchModels)
	rg.GET("/models", h.GetAllAvailableModels)  // 获取所有可用模型（用于 Agent 创建）
	rg.GET("/:id", h.GetProvider)
	rg.PUT("/:id", h.UpdateProvider)
	rg.DELETE("/:id", h.DeleteProvider)
	rg.POST("/:id/test", h.TestProvider)
	rg.POST("/:id/sync", h.SyncProviderModels) // 同步模型（改为更短的路径）
	rg.GET("/:id/models", h.GetProviderModels) // 获取指定 Provider 的模型列表
}

// GetProviderModels - GET /api/v1/providers/:id/models
// 获取指定 Provider 的可用模型列表（从缓存或实时拉取）
func (h *ProvidersHandler) GetProviderModels(c *gin.Context) {
	tenantID, exists := c.Get("tenant_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Unauthorized",
		})
		return
	}

	providerID := c.Param("id")
	
	// 查询 Provider
	var provider models.Provider
	if err := h.db.Where("id = ? AND tenant_id = ?", providerID, tenantID).First(&provider).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			c.JSON(http.StatusNotFound, gin.H{
				"success": false,
				"error":   "Provider not found",
			})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to fetch provider",
		})
		return
	}

	// 检查 Provider 是否启用
	if !provider.Enabled {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"error":   "Provider is disabled",
		})
		return
	}

	// 如果已有缓存的模型列表，直接返回
	if len(provider.AvailableModels) > 0 {
		c.JSON(http.StatusOK, gin.H{
			"success": true,
			"data": gin.H{
				"models": provider.AvailableModels,
				"cached": true,
			},
		})
		return
	}

	// 实时拉取模型列表
	modelIDs, err := fetchModelsFromProvider(provider)
	if err != nil {
		c.JSON(http.StatusOK, gin.H{
			"success": false,
			"error":   fmt.Sprintf("Failed to fetch models: %v", err),
		})
		return
	}

	// 更新缓存（可选：异步更新数据库）
	go func() {
		h.db.Model(&provider).Update("available_models", modelIDs)
	}()

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data": gin.H{
			"models": modelIDs,
			"cached": false,
		},
	})
}

// GetAllAvailableModels - GET /api/v1/providers/models
// 获取所有已启用 Provider 的可用模型（用于 Agent 创建时选择）
func (h *ProvidersHandler) GetAllAvailableModels(c *gin.Context) {
	tenantID, exists := c.Get("tenant_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{
			"success": false,
			"error":   "Unauthorized",
		})
		return
	}

	// 查询所有启用的 Providers
	var providers []models.Provider
	if err := h.db.Where("tenant_id = ? AND enabled = ?", tenantID, true).Find(&providers).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"error":   "Failed to fetch providers",
		})
		return
	}

	// 收集所有模型
	type ModelInfo struct {
		ID         string `json:"id"`
		ProviderID string `json:"provider_id"`
		Provider   string `json:"provider"`
		Type       string `json:"type"`
	}

	allModels := make([]ModelInfo, 0)
	for _, provider := range providers {
		// 优先使用缓存的模型列表
		var modelIDs []string
		if len(provider.AvailableModels) > 0 {
			modelIDs = provider.AvailableModels
		} else {
			// 如果没有缓存，实时拉取
			fetched, err := fetchModelsFromProvider(provider)
			if err != nil {
				// 跳过失败的 Provider，记录日志
				fmt.Printf("Warning: Failed to fetch models from provider %s: %v\n", provider.Name, err)
				continue
			}
			modelIDs = fetched
			
			// 异步更新缓存
			go func(p models.Provider, models []string) {
				h.db.Model(&p).Update("available_models", models)
			}(provider, modelIDs)
		}

		// 添加到结果中
		for _, modelID := range modelIDs {
			allModels = append(allModels, ModelInfo{
				ID:         modelID,
				ProviderID: provider.ID.String(),
				Provider:   provider.Name,
				Type:       string(provider.Type),
			})
		}
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data": gin.H{
			"models": allModels,
			"total":  len(allModels),
		},
	})
}
