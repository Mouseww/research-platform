package api

import (
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"research-platform/backend/internal/models"
	"research-platform/backend/internal/storage"
)

type FilesHandler struct {
	db            *gorm.DB
	seaweedClient *storage.SeaweedFSClient
}

func NewFilesHandler(db *gorm.DB, seaweedClient *storage.SeaweedFSClient) *FilesHandler {
	return &FilesHandler{
		db:            db,
		seaweedClient: seaweedClient,
	}
}

// ListFiles 获取文件列表
func (h *FilesHandler) ListFiles(c *gin.Context) {
	userID := c.MustGet("user_id").(uuid.UUID)
	projectID := c.Query("project_id")

	query := h.db.Where("uploader_id = ?", userID)
	if projectID != "" {
		query = query.Where("project_id = ?", projectID)
	}

	var files []models.File
	if err := query.Order("created_at DESC").Find(&files).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to list files"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"files": files,
		"total": len(files),
	})
}

// UploadFile 上传文件
func (h *FilesHandler) UploadFile(c *gin.Context) {
	userID := c.MustGet("user_id").(uuid.UUID)
	tenantID, ok := c.Get("tenant_id")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Tenant ID not found in context"})
		return
	}
	tenantUUID := tenantID.(uuid.UUID)
	projectIDStr := c.PostForm("project_id")

	file, err := c.FormFile("file")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "No file uploaded"})
		return
	}

	// 生成唯一文件名
	ext := filepath.Ext(file.Filename)
	newFileName := fmt.Sprintf("%s_%d%s", uuid.New().String(), time.Now().Unix(), ext)

	// 保存到本地临时目录（实际应该上传到 SeaweedFS）
	uploadPath := filepath.Join("/tmp/research_uploads", tenantUUID.String())
	
	// 创建目录
	if err := os.MkdirAll(uploadPath, 0755); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create upload directory"})
		return
	}
	
	savePath := filepath.Join(uploadPath, newFileName)

	if err := c.SaveUploadedFile(file, savePath); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to save file"})
		return
	}

	// 解析 project_id（如果提供）
	var projectID uuid.UUID
	if projectIDStr != "" {
		pid, err := uuid.Parse(projectIDStr)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid project_id"})
			return
		}
		projectID = pid
	} else {
		// 如果没有提供项目 ID，使用一个默认值或返回错误
		// 这里我们需要一个默认项目，或者让用户必须提供
		c.JSON(http.StatusBadRequest, gin.H{"error": "project_id is required"})
		return
	}

	// 创建数据库记录
	fileRecord := models.File{
		ProjectID:  projectID,
		UploaderID: userID,
		Name:       file.Filename,
		Size:       file.Size,
		MimeType:   file.Header.Get("Content-Type"),
		Path:       savePath,
		Status:     "active",
		Metadata:   "{}",
	}

	if err := h.db.Create(&fileRecord).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create file record"})
		return
	}

	c.JSON(http.StatusCreated, gin.H{
		"file": fileRecord,
		"message": "File uploaded successfully",
	})
}

// GetFile 获取文件详情
func (h *FilesHandler) GetFile(c *gin.Context) {
	fileID := c.Param("id")
	userID := c.MustGet("user_id").(uuid.UUID)

	var file models.File
	if err := h.db.Where("id = ? AND uploader_id = ?", fileID, userID).First(&file).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			c.JSON(http.StatusNotFound, gin.H{"error": "File not found"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to get file"})
		return
	}

	c.JSON(http.StatusOK, file)
}

// DownloadFile 下载文件
func (h *FilesHandler) DownloadFile(c *gin.Context) {
	fileID := c.Param("id")
	userID := c.MustGet("user_id").(uuid.UUID)

	var file models.File
	if err := h.db.Where("id = ? AND uploader_id = ?", fileID, userID).First(&file).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			c.JSON(http.StatusNotFound, gin.H{"error": "File not found"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to get file"})
		return
	}

	c.FileAttachment(file.Path, file.Name)
}

// DeleteFile 删除文件
func (h *FilesHandler) DeleteFile(c *gin.Context) {
	fileID := c.Param("id")
	userID := c.MustGet("user_id").(uuid.UUID)

	var file models.File
	if err := h.db.Where("id = ? AND uploader_id = ?", fileID, userID).First(&file).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			c.JSON(http.StatusNotFound, gin.H{"error": "File not found"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to get file"})
		return
	}

	// 删除数据库记录
	if err := h.db.Delete(&file).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to delete file"})
		return
	}

	// 删除实际文件
	// 首先尝试从本地删除
	if err := os.Remove(file.Path); err != nil {
		// 本地删除失败，可能是 SeaweedFS 存储
		// 如果文件路径以 /files/ 开头，说明在 SeaweedFS
		if filepath.HasPrefix(file.Path, "/files/") {
			if err := h.seaweedClient.DeleteFile(file.Path); err != nil {
				// 记录错误但不阻塞响应（数据库记录已删除）
				fmt.Printf("Failed to delete file from SeaweedFS: %v\n", err)
			}
		}
	}

	c.JSON(http.StatusOK, gin.H{"message": "File deleted successfully"})
}

// RegisterRoutes 注册路由
func (h *FilesHandler) RegisterRoutes(rg *gin.RouterGroup) {
	rg.GET("", h.ListFiles)
	rg.POST("/upload", h.UploadFile)
	rg.GET("/:id", h.GetFile)
	rg.GET("/:id/download", h.DownloadFile)
	rg.DELETE("/:id", h.DeleteFile)
}
