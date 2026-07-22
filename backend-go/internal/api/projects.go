package api

import (
	"fmt"
	"net/http"
	"research-platform/backend/internal/middleware"
	"research-platform/backend/internal/models"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type ProjectHandler struct {
	db *gorm.DB
	jwtSecret string
}

func NewProjectHandler(db *gorm.DB, jwtSecret string) *ProjectHandler {
	return &ProjectHandler{db: db, jwtSecret: jwtSecret}
}

type CreateProjectRequest struct {
	Name        string `json:"name" binding:"required"`
	Description string `json:"description"`
	Visibility  string `json:"visibility"`
}

func (h *ProjectHandler) Create(c *gin.Context) {
	var req CreateProjectRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	userID := c.MustGet("user_id").(uuid.UUID)
	tenantID := c.MustGet("tenant_id").(uuid.UUID)

	// 创建项目
	project := models.Project{
		TenantID:    tenantID,
		Name:        req.Name,
		Description: req.Description,
		OwnerID:     userID,
		Visibility:  models.ProjectVisibility(req.Visibility),
		Status:      "active",
		StoragePath: fmt.Sprintf("/tenants/%s/projects/%s", tenantID, uuid.New()),
		Tags:        "[]",
		Metadata:    "{}",
	}

	if err := h.db.Create(&project).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create project"})
		return
	}

	// 添加项目成员（Owner）
	member := models.ProjectMember{
		ProjectID: project.ID,
		UserID:    userID,
		Role:      "owner",
	}
	h.db.Create(&member)

	c.JSON(http.StatusCreated, project)
}

func (h *ProjectHandler) List(c *gin.Context) {
	userID := c.MustGet("user_id").(uuid.UUID)
	tenantID := c.MustGet("tenant_id").(uuid.UUID)

	var projects []models.Project
	// 查询用户有权限的项目
	if err := h.db.Joins("JOIN project_members ON project_members.project_id = projects.id").
		Where("projects.tenant_id = ? AND project_members.user_id = ?", tenantID, userID).
		Preload("Owner").
		Find(&projects).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch projects"})
		return
	}

	c.JSON(http.StatusOK, projects)
}

func (h *ProjectHandler) Get(c *gin.Context) {
	projectID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid project ID"})
		return
	}

	var project models.Project
	if err := h.db.Preload("Owner").Preload("Tenant").First(&project, projectID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Project not found"})
		return
	}

	c.JSON(http.StatusOK, project)
}

func (h *ProjectHandler) Update(c *gin.Context) {
	projectID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid project ID"})
		return
	}

	var req CreateProjectRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	var project models.Project
	if err := h.db.First(&project, projectID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Project not found"})
		return
	}

	// 更新字段
	project.Name = req.Name
	project.Description = req.Description
	if req.Visibility != "" {
		project.Visibility = models.ProjectVisibility(req.Visibility)
	}

	if err := h.db.Save(&project).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to update project"})
		return
	}

	c.JSON(http.StatusOK, project)
}

func (h *ProjectHandler) Delete(c *gin.Context) {
	projectID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid project ID"})
		return
	}

	if err := h.db.Delete(&models.Project{}, projectID).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to delete project"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "Project deleted"})
}


func (h *ProjectHandler) ListMembers(c *gin.Context) {
	projectID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid project ID"})
		return
	}
	tenantID := c.MustGet("tenant_id").(uuid.UUID)

	var project models.Project
	if err := h.db.Where("id = ? AND tenant_id = ?", projectID, tenantID).First(&project).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Project not found"})
		return
	}

	var members []models.ProjectMember
	if err := h.db.Preload("User").Where("project_id = ?", projectID).Find(&members).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to list members"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"members": members, "total": len(members)})
}

func (h *ProjectHandler) AddMember(c *gin.Context) {
	projectID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid project ID"})
		return
	}
	userID := c.MustGet("user_id").(uuid.UUID)
	tenantID := c.MustGet("tenant_id").(uuid.UUID)

	var req struct {
		UserID string `json:"user_id"`
		Email  string `json:"email"`
		Role   string `json:"role"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	role := req.Role
	if role == "" {
		role = "member"
	}

	var project models.Project
	if err := h.db.Where("id = ? AND tenant_id = ?", projectID, tenantID).First(&project).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Project not found"})
		return
	}
	// Only owner or admin can add
	roleCtx := c.GetString("role")
	if project.OwnerID != userID && roleCtx != "admin" && roleCtx != "tenant_admin" && roleCtx != "pi" {
		var me models.ProjectMember
		if err := h.db.Where("project_id = ? AND user_id = ? AND role IN ?", projectID, userID, []string{"owner", "admin"}).First(&me).Error; err != nil {
			c.JSON(http.StatusForbidden, gin.H{"error": "Permission denied"})
			return
		}
	}

	var target models.User
	if req.UserID != "" {
		uid, err := uuid.Parse(req.UserID)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid user_id"})
			return
		}
		if err := h.db.Where("id = ? AND tenant_id = ?", uid, tenantID).First(&target).Error; err != nil {
			c.JSON(http.StatusNotFound, gin.H{"error": "User not found in tenant"})
			return
		}
	} else if req.Email != "" {
		if err := h.db.Where("email = ? AND tenant_id = ?", req.Email, tenantID).First(&target).Error; err != nil {
			c.JSON(http.StatusNotFound, gin.H{"error": "User not found in tenant (invite them first)"})
			return
		}
	} else {
		c.JSON(http.StatusBadRequest, gin.H{"error": "user_id or email required"})
		return
	}

	var existing models.ProjectMember
	if err := h.db.Where("project_id = ? AND user_id = ?", projectID, target.ID).First(&existing).Error; err == nil {
		existing.Role = role
		h.db.Save(&existing)
		h.db.Preload("User").First(&existing, existing.ID)
		c.JSON(http.StatusOK, existing)
		return
	}

	member := models.ProjectMember{
		ProjectID: projectID,
		UserID:    target.ID,
		Role:      role,
	}
	if err := h.db.Create(&member).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to add member"})
		return
	}
	h.db.Preload("User").First(&member, member.ID)
	c.JSON(http.StatusCreated, member)
}

func (h *ProjectHandler) RemoveMember(c *gin.Context) {
	projectID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid project ID"})
		return
	}
	memberID, err := uuid.Parse(c.Param("memberId"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid member ID"})
		return
	}
	userID := c.MustGet("user_id").(uuid.UUID)
	tenantID := c.MustGet("tenant_id").(uuid.UUID)

	var project models.Project
	if err := h.db.Where("id = ? AND tenant_id = ?", projectID, tenantID).First(&project).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Project not found"})
		return
	}
	roleCtx := c.GetString("role")
	if project.OwnerID != userID && roleCtx != "admin" && roleCtx != "tenant_admin" && roleCtx != "pi" {
		c.JSON(http.StatusForbidden, gin.H{"error": "Permission denied"})
		return
	}

	if err := h.db.Where("id = ? AND project_id = ?", memberID, projectID).Delete(&models.ProjectMember{}).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to remove member"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Member removed"})
}

func (h *ProjectHandler) RegisterRoutes(rg *gin.RouterGroup) {
	projects := rg.Group("/projects")
	projects.Use(middleware.JWTAuth(h.jwtSecret))
	{
		projects.POST("", h.Create)
		projects.GET("", h.List)
		projects.GET("/:id", h.Get)
		projects.PUT("/:id", h.Update)
		projects.DELETE("/:id", h.Delete)
		projects.GET("/:id/members", h.ListMembers)
		projects.POST("/:id/members", h.AddMember)
		projects.DELETE("/:id/members/:memberId", h.RemoveMember)
	}
}
