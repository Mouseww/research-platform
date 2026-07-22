package api

import (
	"fmt"
	"net/http"
	"research-platform/backend/internal/models"
	"research-platform/backend/internal/storage"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type OnboardingHandler struct {
	db            *gorm.DB
	seaweedClient *storage.SeaweedFSClient
}

func NewOnboardingHandler(db *gorm.DB, seaweedClient *storage.SeaweedFSClient) *OnboardingHandler {
	return &OnboardingHandler{
		db:            db,
		seaweedClient: seaweedClient,
	}
}

type CompleteOnboardingRequest struct {
	Role       string   `json:"role" binding:"required"`
	AgentType  string   `json:"agent_type" binding:"required"`
	KnowledgeFiles []string `json:"knowledge_files"`
}

// POST /api/v1/onboarding/complete
func (h *OnboardingHandler) Complete(c *gin.Context) {
	var req CompleteOnboardingRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	userID := c.MustGet("user_id").(uuid.UUID)

	// 更新用户的 role 和偏好
	updates := map[string]interface{}{
		"role": req.Role,
		"metadata": `{"agent_type": "` + req.AgentType + `", "onboarding_completed": true}`,
	}

	if err := h.db.Model(&models.User{}).Where("id = ?", userID).Updates(updates).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to update user preferences"})
		return
	}

	// 处理知识库文件上传到 SeaweedFS
	if len(req.KnowledgeFiles) > 0 {
		// KnowledgeFiles 包含已上传文件的 ID (UUID string)
		// 从 Files 表中获取文件信息并创建 KnowledgeFile 记录
		for _, fileIDStr := range req.KnowledgeFiles {
			fileID, err := uuid.Parse(fileIDStr)
			if err != nil {
				fmt.Printf("Invalid file ID: %s, error: %v\n", fileIDStr, err)
				continue
			}

			// 查询文件信息
			var file models.File
			if err := h.db.Where("id = ? AND user_id = ?", fileID, userID).First(&file).Error; err != nil {
				fmt.Printf("File not found: %s, error: %v\n", fileIDStr, err)
				continue
			}

			// 创建 KnowledgeFile 记录
			knowledgeFile := models.KnowledgeFile{
				ID:       uuid.New(),
				UserID:   userID,
				FileID:   fileID,
				FileName: file.Name,
				FilePath: file.Path,
				FileSize: file.Size,
				Status:   "uploaded",
			}

			if err := h.db.Create(&knowledgeFile).Error; err != nil {
				fmt.Printf("Failed to create knowledge file record: %v\n", err)
				// 继续处理其他文件，不阻塞 onboarding
			}
		}
	}

	// 创建默认的 Agent 会话
	if req.AgentType != "" {
		// 查找对应类型的默认 Agent
		var agent models.Agent
		if err := h.db.Where("name = ? OR system_prompt LIKE ?", req.AgentType, "%"+req.AgentType+"%").First(&agent).Error; err == nil {
			// 创建新会话
			agentID := agent.ID
			conversation := models.Conversation{
				ID:        uuid.New(),
				UserID:    userID,
				AgentID:   &agentID,
				Title:     fmt.Sprintf("与 %s 的对话", agent.Name),
				CreatedAt: time.Now(),
				UpdatedAt: time.Now(),
			}
			if err := h.db.Create(&conversation).Error; err != nil {
				// 记录错误但不阻塞 onboarding
				fmt.Printf("Failed to create default conversation: %v\n", err)
			}
		}
	}

	c.JSON(http.StatusOK, gin.H{
		"message": "Onboarding completed successfully",
		"redirect": "/agents/new",
	})
}
