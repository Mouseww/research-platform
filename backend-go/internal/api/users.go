package api

import (
	"encoding/json"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
	"research-platform/backend/internal/models"
)

type UsersHandler struct {
	db *gorm.DB
}

func NewUsersHandler(db *gorm.DB) *UsersHandler {
	return &UsersHandler{db: db}
}

func (h *UsersHandler) isAdmin(c *gin.Context) bool {
	role := c.GetString("role")
	return role == "admin" || role == "tenant_admin" || role == "pi"
}

// GetCurrentUser 获取当前用户详细信息
func (h *UsersHandler) GetCurrentUser(c *gin.Context) {
	userID, ok := c.Get("user_id")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "User ID not found in context"})
		return
	}
	uid := userID.(uuid.UUID)

	var user models.User
	if err := h.db.Preload("Tenant").First(&user, "id = ?", uid).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			c.JSON(http.StatusNotFound, gin.H{"error": "User not found"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to get user"})
		return
	}

	c.JSON(http.StatusOK, user)
}

// ListUsers 获取用户列表（管理员：全量；普通用户：本租户）
func (h *UsersHandler) ListUsers(c *gin.Context) {
	tenantID, ok := c.Get("tenant_id")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}

	q := h.db.Preload("Tenant").Where("deleted_at IS NULL")
	// Non-admin only sees own tenant
	if !h.isAdmin(c) {
		q = q.Where("tenant_id = ?", tenantID)
	} else {
		// Admin can filter by tenant; default current tenant for team UX
		if t := c.Query("tenant_id"); t != "" {
			q = q.Where("tenant_id = ?", t)
		} else if c.Query("all") != "1" {
			q = q.Where("tenant_id = ?", tenantID)
		}
	}

	if search := strings.TrimSpace(c.Query("search")); search != "" {
		like := "%" + search + "%"
		q = q.Where("email ILIKE ? OR full_name ILIKE ?", like, like)
	}
	if role := c.Query("role"); role != "" {
		q = q.Where("role = ?", role)
	}
	if status := c.Query("status"); status != "" {
		q = q.Where("status = ?", status)
	}

	var users []models.User
	if err := q.Order("created_at DESC").Find(&users).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to list users"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"users": users,
		"total": len(users),
	})
}

// CreateUser 管理员创建用户
func (h *UsersHandler) CreateUser(c *gin.Context) {
	if !h.isAdmin(c) {
		c.JSON(http.StatusForbidden, gin.H{"error": "Permission denied"})
		return
	}

	var req struct {
		Email    string `json:"email" binding:"required,email"`
		Password string `json:"password" binding:"required,min=8"`
		FullName string `json:"full_name"`
		Role     string `json:"role"`
		Status   string `json:"status"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	tenantID := c.MustGet("tenant_id").(uuid.UUID)

	var existing models.User
	if err := h.db.Where("email = ?", strings.ToLower(req.Email)).First(&existing).Error; err == nil {
		c.JSON(http.StatusConflict, gin.H{"error": "Email already registered"})
		return
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to hash password"})
		return
	}

	fullName := strings.TrimSpace(req.FullName)
	if fullName == "" {
		fullName = strings.Split(req.Email, "@")[0]
	}
	role := req.Role
	if role == "" {
		role = "researcher"
	}
	status := req.Status
	if status == "" {
		status = "active"
	}

	user := models.User{
		TenantID:     tenantID,
		Email:        strings.ToLower(req.Email),
		PasswordHash: string(hash),
		FullName:     fullName,
		Role:         models.UserRole(role),
		Status:       status,
		Metadata:     "{}",
	}
	if err := h.db.Create(&user).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create user"})
		return
	}
	h.db.Preload("Tenant").First(&user, "id = ?", user.ID)
	c.JSON(http.StatusCreated, user)
}

// UpdateUser 更新用户信息
func (h *UsersHandler) UpdateUser(c *gin.Context) {
	userID := c.Param("id")
	currentUserID, ok := c.Get("user_id")
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "User ID not found in context"})
		return
	}
	currentUUID := currentUserID.(uuid.UUID)
	isSelf := userID == currentUUID.String()
	admin := h.isAdmin(c)

	if !isSelf && !admin {
		c.JSON(http.StatusForbidden, gin.H{"error": "Permission denied"})
		return
	}

	uid, err := uuid.Parse(userID)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid user ID"})
		return
	}

	var req struct {
		FullName      *string                `json:"full_name"`
		ResearchField *string                `json:"research_field"`
		Interests     *[]string              `json:"interests"`
		Institution   *string                `json:"institution"`
		Role          *string                `json:"role"`
		Status        *string                `json:"status"`
		Password      *string                `json:"password"`
		Metadata      *map[string]interface{} `json:"metadata"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	var user models.User
	if err := h.db.First(&user, "id = ?", uid).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			c.JSON(http.StatusNotFound, gin.H{"error": "User not found"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to get user"})
		return
	}

	updates := make(map[string]interface{})
	if req.FullName != nil {
		updates["full_name"] = *req.FullName
	}
	// Role/status/password only admin (or self password via ChangePassword)
	if admin {
		if req.Role != nil {
			updates["role"] = *req.Role
		}
		if req.Status != nil {
			updates["status"] = *req.Status
		}
		if req.Password != nil && *req.Password != "" {
			if len(*req.Password) < 8 {
				c.JSON(http.StatusBadRequest, gin.H{"error": "Password must be at least 8 characters"})
				return
			}
			hash, err := bcrypt.GenerateFromPassword([]byte(*req.Password), bcrypt.DefaultCost)
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to hash password"})
				return
			}
			updates["password_hash"] = string(hash)
		}
	}

	// Merge profile fields into metadata
	meta := map[string]interface{}{}
	if user.Metadata != "" {
		_ = json.Unmarshal([]byte(user.Metadata), &meta)
	}
	if req.Metadata != nil {
		for k, v := range *req.Metadata {
			meta[k] = v
		}
	}
	if req.ResearchField != nil {
		meta["research_field"] = *req.ResearchField
	}
	if req.Institution != nil {
		meta["institution"] = *req.Institution
	}
	if req.Interests != nil {
		meta["interests"] = *req.Interests
	}
	if req.ResearchField != nil || req.Institution != nil || req.Interests != nil || req.Metadata != nil {
		b, _ := json.Marshal(meta)
		updates["metadata"] = string(b)
	}

	if len(updates) == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "No fields to update"})
		return
	}

	if err := h.db.Model(&user).Updates(updates).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to update user"})
		return
	}

	if err := h.db.Preload("Tenant").First(&user, "id = ?", uid).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to reload user"})
		return
	}

	c.JSON(http.StatusOK, user)
}

// DeleteUser soft-delete user (admin)
func (h *UsersHandler) DeleteUser(c *gin.Context) {
	if !h.isAdmin(c) {
		c.JSON(http.StatusForbidden, gin.H{"error": "Permission denied"})
		return
	}
	uid, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid user ID"})
		return
	}
	current := c.MustGet("user_id").(uuid.UUID)
	if uid == current {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Cannot delete yourself"})
		return
	}
	var user models.User
	if err := h.db.First(&user, "id = ?", uid).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "User not found"})
		return
	}
	// Soft delete + deactivate
	h.db.Model(&user).Update("status", "inactive")
	if err := h.db.Delete(&user).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to delete user"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "User deleted"})
}

// ChangePassword self-service password change
func (h *UsersHandler) ChangePassword(c *gin.Context) {
	uid := c.MustGet("user_id").(uuid.UUID)
	var req struct {
		CurrentPassword string `json:"current_password" binding:"required"`
		NewPassword     string `json:"new_password" binding:"required,min=8"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	var user models.User
	if err := h.db.First(&user, "id = ?", uid).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "User not found"})
		return
	}
	if err := bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(req.CurrentPassword)); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Current password is incorrect"})
		return
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(req.NewPassword), bcrypt.DefaultCost)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to hash password"})
		return
	}
	if err := h.db.Model(&user).Update("password_hash", string(hash)).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to update password"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Password updated"})
}

// GetTeam 当前租户（团队）概览
func (h *UsersHandler) GetTeam(c *gin.Context) {
	tenantID := c.MustGet("tenant_id").(uuid.UUID)
	userID := c.MustGet("user_id").(uuid.UUID)

	var tenant models.Tenant
	if err := h.db.First(&tenant, "id = ?", tenantID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Tenant not found"})
		return
	}

	var memberCount int64
	h.db.Model(&models.User{}).Where("tenant_id = ? AND deleted_at IS NULL", tenantID).Count(&memberCount)

	var projectCount int64
	h.db.Model(&models.Project{}).Where("tenant_id = ? AND deleted_at IS NULL", tenantID).Count(&projectCount)

	var fileCount int64
	h.db.Model(&models.File{}).
		Joins("JOIN projects ON projects.id = files.project_id").
		Where("projects.tenant_id = ? AND files.deleted_at IS NULL", tenantID).
		Count(&fileCount)

	var conversationCount int64
	h.db.Model(&models.Conversation{}).
		Joins("JOIN users ON users.id = conversations.user_id").
		Where("users.tenant_id = ? AND conversations.deleted_at IS NULL", tenantID).
		Count(&conversationCount)

	var members []models.User
	h.db.Where("tenant_id = ? AND deleted_at IS NULL", tenantID).
		Order("created_at ASC").Limit(50).Find(&members)

	var projects []models.Project
	// Projects user can access (member or same tenant internal/public)
	h.db.Joins("LEFT JOIN project_members ON project_members.project_id = projects.id AND project_members.user_id = ? AND project_members.deleted_at IS NULL", userID).
		Where("projects.tenant_id = ? AND projects.deleted_at IS NULL AND (project_members.id IS NOT NULL OR projects.owner_id = ? OR projects.visibility IN ?)",
			tenantID, userID, []string{"internal", "public", "shared"}).
		Preload("Owner").
		Order("projects.updated_at DESC").
		Limit(50).
		Find(&projects)

	c.JSON(http.StatusOK, gin.H{
		"tenant": tenant,
		"stats": gin.H{
			"members":       memberCount,
			"projects":      projectCount,
			"files":         fileCount,
			"conversations": conversationCount,
		},
		"members":  members,
		"projects": projects,
	})
}

// InviteTeamMember 邀请/添加团队成员（创建用户到当前租户）
func (h *UsersHandler) InviteTeamMember(c *gin.Context) {
	if !h.isAdmin(c) {
		c.JSON(http.StatusForbidden, gin.H{"error": "Permission denied"})
		return
	}
	// Reuse CreateUser
	h.CreateUser(c)
}

// RegisterRoutes 注册路由
func (h *UsersHandler) RegisterRoutes(rg *gin.RouterGroup) {
	rg.GET("/me", h.GetCurrentUser)
	rg.GET("", h.ListUsers)
	rg.POST("", h.CreateUser)
	rg.PUT("/:id", h.UpdateUser)
	rg.PATCH("/:id", h.UpdateUser)
	rg.DELETE("/:id", h.DeleteUser)
	rg.POST("/me/password", h.ChangePassword)
}

// RegisterTeamRoutes team space routes under /team
func (h *UsersHandler) RegisterTeamRoutes(rg *gin.RouterGroup) {
	rg.GET("", h.GetTeam)
	rg.GET("/members", h.ListUsers)
	rg.POST("/members", h.InviteTeamMember)
}
