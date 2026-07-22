package api

import (
	"log"
	"net/http"
	"strings"
	"time"
	"research-platform/backend/internal/errors"
	"research-platform/backend/internal/middleware"
	"research-platform/backend/internal/models"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

type AuthHandler struct {
	db        *gorm.DB
	jwtSecret string
}

func NewAuthHandler(db *gorm.DB, jwtSecret string) *AuthHandler {
	return &AuthHandler{db: db, jwtSecret: jwtSecret}
}

type RegisterRequest struct {
	Email     string `json:"email" binding:"required,email"`
	Password  string `json:"password" binding:"required,min=8"`
	FullName  string `json:"full_name"` // 可选，默认使用邮箱前缀
	TenantName string `json:"tenant_name"` // 可选：创建新租户
}

type LoginRequest struct {
	Email    string `json:"email" binding:"required,email"`
	Password string `json:"password" binding:"required"`
}

type AuthResponse struct {
	Token        string       `json:"token"`
	RefreshToken string       `json:"refresh_token"`
	User         *models.User `json:"user"`
}

func (h *AuthHandler) Register(c *gin.Context) {
	var req RegisterRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		errors.RespondWithError(c, errors.NewBadRequest("Invalid request body", err.Error()))
		return
	}

	// 检查邮箱是否已存在
	var existingUser models.User
	if err := h.db.Where("email = ?", req.Email).First(&existingUser).Error; err == nil {
		errors.RespondWithError(c, errors.NewConflict("Email already exists", nil))
		return
	}

	// 哈希密码
	hashedPassword, err := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost)
	if err != nil {
		errors.RespondWithError(c, errors.NewInternalError("Failed to hash password", err))
		return
	}

	// 创建租户（如果指定）
	var tenantID uuid.UUID
	if req.TenantName != "" {
		tenant := models.Tenant{
			Name:        req.TenantName,
			DisplayName: req.TenantName,
			Status:      "active",
			Metadata:    "{}",
		}
		if err := h.db.Create(&tenant).Error; err != nil {
			errors.RespondWithError(c, errors.NewInternalError("Failed to create tenant", err))
			return
		}
		tenantID = tenant.ID
	} else {
		// 使用默认租户
		var defaultTenant models.Tenant
		if err := h.db.Where("name = ?", "default").First(&defaultTenant).Error; err != nil {
			// 创建默认租户
			defaultTenant = models.Tenant{
				Name:        "default",
				DisplayName: "Default Tenant",
				Status:      "active",
				Metadata:    "{}",
			}
			if err := h.db.Create(&defaultTenant).Error; err != nil {
				errors.RespondWithError(c, errors.NewInternalError("Failed to create default tenant", err))
				return
			}
		}
		tenantID = defaultTenant.ID
	}

	// 如果未提供 FullName，使用邮箱前缀作为默认值
	fullName := req.FullName
	if fullName == "" {
		fullName = req.Email[:strings.Index(req.Email, "@")]
	}

	// 创建用户
	user := models.User{
		TenantID:     tenantID,
		Email:        req.Email,
		PasswordHash: string(hashedPassword),
		FullName:     fullName,
		Role:         models.RoleResearcher,
		Status:       "active",
		Metadata:     "{}",
	}

	if err := h.db.Create(&user).Error; err != nil {
		errors.RespondWithError(c, errors.NewInternalError("Failed to create user", err))
		return
	}

	// 生成 JWT access token
	token, err := middleware.GenerateToken(user.ID, user.TenantID, string(user.Role), h.jwtSecret)
	if err != nil {
		errors.RespondWithError(c, errors.NewInternalError("Failed to generate token", err))
		return
	}

	// 生成 refresh token
	refreshToken, err := middleware.GenerateRefreshToken(user.ID, user.TenantID, string(user.Role), h.jwtSecret)
	if err != nil {
		errors.RespondWithError(c, errors.NewInternalError("Failed to generate refresh token", err))
		return
	}

	// 保存 refresh token 到数据库
	refreshTokenModel := models.RefreshToken{
		UserID:    user.ID,
		Token:     refreshToken,
		ExpiresAt: time.Now().Add(7 * 24 * time.Hour),
	}
	if err := h.db.Create(&refreshTokenModel).Error; err != nil {
		errors.RespondWithError(c, errors.NewInternalError("Failed to save refresh token", err))
		return
	}

	c.JSON(http.StatusCreated, AuthResponse{
		Token:        token,
		RefreshToken: refreshToken,
		User:         &user,
	})
}

func (h *AuthHandler) Login(c *gin.Context) {
	var req LoginRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		errors.RespondWithError(c, errors.NewBadRequest("Invalid request body", err.Error()))
		return
	}

	// DEBUG: 记录登录尝试
	log.Printf("[DEBUG] Login attempt: email=%s, password_length=%d", req.Email, len(req.Password))

	// 查找用户
	var user models.User
	if err := h.db.Where("email = ?", req.Email).First(&user).Error; err != nil {
		log.Printf("[DEBUG] User not found: email=%s, error=%v", req.Email, err)
		errors.RespondWithError(c, errors.NewUnauthorized("Invalid credentials"))
		return
	}

	log.Printf("[DEBUG] User found: id=%s, email=%s, hash_length=%d", user.ID, user.Email, len(user.PasswordHash))

	// 验证密码
	if err := bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(req.Password)); err != nil {
		log.Printf("[DEBUG] Password mismatch: error=%v", err)
		errors.RespondWithError(c, errors.NewUnauthorized("Invalid credentials"))
		return
	}

	log.Printf("[DEBUG] Password matched! Generating token...")

	// 生成 JWT access token
	token, err := middleware.GenerateToken(user.ID, user.TenantID, string(user.Role), h.jwtSecret)
	if err != nil {
		errors.RespondWithError(c, errors.NewInternalError("Failed to generate token", err))
		return
	}

	// 生成并保存 refresh token（带 jti，避免同秒碰撞）
	// 清理该用户已过期/过多的旧 token，降低唯一约束冲突与表膨胀
	h.db.Where("user_id = ? AND expires_at < ?", user.ID, time.Now()).Delete(&models.RefreshToken{})

	var refreshToken string
	for attempt := 0; attempt < 3; attempt++ {
		refreshToken, err = middleware.GenerateRefreshToken(user.ID, user.TenantID, string(user.Role), h.jwtSecret)
		if err != nil {
			errors.RespondWithError(c, errors.NewInternalError("Failed to generate refresh token", err))
			return
		}
		refreshTokenModel := models.RefreshToken{
			UserID:    user.ID,
			Token:     refreshToken,
			ExpiresAt: time.Now().Add(7 * 24 * time.Hour),
		}
		if err = h.db.Create(&refreshTokenModel).Error; err == nil {
			break
		}
		// 极少数情况下仍可能撞库，重试重新签发
		log.Printf("[WARN] save refresh token attempt %d failed: %v", attempt+1, err)
		if attempt == 2 {
			// 最后兜底：登录仍返回 access token，refresh 失败不阻断登录
			log.Printf("[WARN] refresh token not saved after retries; continuing with access token only")
			refreshToken = ""
			err = nil
		}
	}

	// 更新最近登录时间（忽略错误）
	now := time.Now()
	_ = h.db.Model(&user).Update("last_login_at", now).Error
	user.LastLoginAt = &now

	c.JSON(http.StatusOK, AuthResponse{
		Token:        token,
		RefreshToken: refreshToken,
		User:         &user,
	})
}

func (h *AuthHandler) GetCurrentUser(c *gin.Context) {
	userID := c.MustGet("user_id").(uuid.UUID)

	var user models.User
	if err := h.db.Preload("Tenant").First(&user, userID).Error; err != nil {
		errors.RespondWithError(c, errors.NewNotFound("User"))
		return
	}

	c.JSON(http.StatusOK, user)
}

// RefreshToken 刷新访问令牌
func (h *AuthHandler) RefreshToken(c *gin.Context) {
	var req struct {
		RefreshToken string `json:"refresh_token" binding:"required"`
	}

	if err := c.ShouldBindJSON(&req); err != nil {
		errors.RespondWithError(c, errors.NewBadRequest("Invalid request body", err.Error()))
		return
	}

	// 验证 refresh token
	claims, err := middleware.ValidateRefreshToken(req.RefreshToken, h.jwtSecret)
	if err != nil {
		errors.RespondWithError(c, errors.NewUnauthorized("Invalid or expired refresh token"))
		return
	}

	// 检查 refresh token 是否在数据库中存在且未过期
	var storedToken models.RefreshToken
	if err := h.db.Where("token = ? AND user_id = ? AND expires_at > ?", req.RefreshToken, claims.UserID, time.Now()).First(&storedToken).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			errors.RespondWithError(c, errors.NewUnauthorized("Refresh token not found or expired"))
		} else {
			errors.RespondWithError(c, errors.NewInternalError("Failed to validate refresh token", err))
		}
		return
	}

	// 获取用户信息
	var user models.User
	if err := h.db.First(&user, claims.UserID).Error; err != nil {
		errors.RespondWithError(c, errors.NewNotFound("User"))
		return
	}

	// 生成新的 access token
	newAccessToken, err := middleware.GenerateToken(user.ID, user.TenantID, string(user.Role), h.jwtSecret)
	if err != nil {
		errors.RespondWithError(c, errors.NewInternalError("Failed to generate access token", err))
		return
	}

	// 生成新的 refresh token
	newRefreshToken, err := middleware.GenerateRefreshToken(user.ID, user.TenantID, string(user.Role), h.jwtSecret)
	if err != nil {
		errors.RespondWithError(c, errors.NewInternalError("Failed to generate refresh token", err))
		return
	}

	// 删除旧的 refresh token
	if err := h.db.Delete(&storedToken).Error; err != nil {
		errors.RespondWithError(c, errors.NewInternalError("Failed to delete old refresh token", err))
		return
	}

	// 保存新的 refresh token
	newRefreshTokenModel := models.RefreshToken{
		UserID:    user.ID,
		Token:     newRefreshToken,
		ExpiresAt: time.Now().Add(7 * 24 * time.Hour),
	}
	if err := h.db.Create(&newRefreshTokenModel).Error; err != nil {
		errors.RespondWithError(c, errors.NewInternalError("Failed to save new refresh token", err))
		return
	}

	c.JSON(http.StatusOK, AuthResponse{
		Token:        newAccessToken,
		RefreshToken: newRefreshToken,
		User:         &user,
	})
}

func (h *AuthHandler) RegisterRoutes(rg *gin.RouterGroup) {
	auth := rg.Group("/auth")
	{
		auth.POST("/register", h.Register)
		auth.POST("/login", h.Login)
		auth.POST("/refresh", h.RefreshToken) // 新增：刷新令牌端点
		auth.GET("/me", middleware.JWTAuth(h.jwtSecret), h.GetCurrentUser)
	}
}
