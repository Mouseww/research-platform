package middleware

import (
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

// AuditLog 审计日志模型（匹配现有数据库结构）
type AuditLog struct {
	ID           uuid.UUID              `gorm:"type:uuid;primary_key;default:gen_random_uuid()" json:"id"`
	TenantID     uuid.UUID              `gorm:"type:uuid;index:idx_audit_tenant_action_time" json:"tenant_id"`
	UserID       *uuid.UUID             `gorm:"type:uuid;index:idx_audit_user_time" json:"user_id"`
	Action       string                 `gorm:"type:text" json:"action"` // HTTP method: GET, POST, PUT, DELETE, etc.
	ResourceType *string                `gorm:"type:text" json:"resource_type"` // API endpoint path
	ResourceID   *uuid.UUID             `gorm:"type:uuid" json:"resource_id,omitempty"`
	IPAddress    *string                `gorm:"type:text" json:"ip_address"`
	UserAgent    *string                `gorm:"type:text" json:"user_agent"`
	Details      map[string]interface{} `gorm:"type:jsonb" json:"details"` // 包含 status_code, duration_ms, error, etc.
	CreatedAt    time.Time              `gorm:"type:timestamptz" json:"created_at"`
}

// TableName 指定表名
func (AuditLog) TableName() string {
	return "audit_logs"
}

// AuditMiddleware 审计日志中间件
// 记录所有 API 请求到数据库，用于安全审计和合规
func AuditMiddleware(db *gorm.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		startTime := time.Now()

		// 处理请求
		c.Next()

		// 收集审计信息
		duration := time.Since(startTime)
		
		// 构建审计日志
		auditLog := AuditLog{
			Action:    c.Request.Method,
			CreatedAt: time.Now(),
		}

		// 资源路径
		resourcePath := c.Request.URL.Path
		auditLog.ResourceType = &resourcePath

		// IP 和 User Agent
		clientIP := c.ClientIP()
		auditLog.IPAddress = &clientIP
		
		userAgent := c.Request.UserAgent()
		if userAgent != "" {
			auditLog.UserAgent = &userAgent
		}

		// Details (JSON)
		auditLog.Details = make(map[string]interface{})
		auditLog.Details["status_code"] = c.Writer.Status()
		auditLog.Details["duration_ms"] = duration.Milliseconds()
		auditLog.Details["method"] = c.Request.Method

		// 添加请求 ID
		if requestID, exists := c.Get("request_id"); exists {
			auditLog.Details["request_id"] = requestID
		}

		// 添加租户和用户信息（如果已认证）
		if tenantID, exists := c.Get("tenant_id"); exists {
			if tid, ok := tenantID.(uuid.UUID); ok {
				auditLog.TenantID = tid
			}
		} else {
			// 如果没有租户ID，使用默认租户（未认证请求）
			auditLog.TenantID = uuid.Nil
		}

		if userID, exists := c.Get("user_id"); exists {
			if uid, ok := userID.(uuid.UUID); ok {
				auditLog.UserID = &uid
			}
		}

		// 记录错误信息
		if len(c.Errors) > 0 {
			auditLog.Details["errors"] = c.Errors.String()
		}

		// 异步保存到数据库（不阻塞响应）
		go func() {
			if err := db.Create(&auditLog).Error; err != nil {
				Logger.WithField("error", err).Error("Failed to save audit log")
			}
		}()
	}
}

// AuditConfig 审计配置
type AuditConfig struct {
	Enabled         bool     // 是否启用审计
	ExcludePaths    []string // 排除的路径（如健康检查）
	IncludeStatuses []int    // 仅记录特定状态码（空=全部）
}

// ConditionalAuditMiddleware 条件审计中间件
// 根据配置选择性记录审计日志
func ConditionalAuditMiddleware(db *gorm.DB, config AuditConfig) gin.HandlerFunc {
	return func(c *gin.Context) {
		// 检查是否启用
		if !config.Enabled {
			c.Next()
			return
		}

		// 检查是否在排除列表
		for _, path := range config.ExcludePaths {
			if c.Request.URL.Path == path {
				c.Next()
				return
			}
		}

		startTime := time.Now()
		c.Next()
		duration := time.Since(startTime)

		// 检查状态码过滤
		statusCode := c.Writer.Status()
		if len(config.IncludeStatuses) > 0 {
			found := false
			for _, status := range config.IncludeStatuses {
				if statusCode == status {
					found = true
					break
				}
			}
			if !found {
				return // 不记录此状态码
			}
		}

		// 记录审计日志
		auditLog := AuditLog{
			Action:    c.Request.Method,
			CreatedAt: time.Now(),
		}

		resourcePath := c.Request.URL.Path
		auditLog.ResourceType = &resourcePath

		clientIP := c.ClientIP()
		auditLog.IPAddress = &clientIP
		
		userAgent := c.Request.UserAgent()
		if userAgent != "" {
			auditLog.UserAgent = &userAgent
		}

		auditLog.Details = make(map[string]interface{})
		auditLog.Details["status_code"] = statusCode
		auditLog.Details["duration_ms"] = duration.Milliseconds()
		auditLog.Details["method"] = c.Request.Method

		if requestID, exists := c.Get("request_id"); exists {
			auditLog.Details["request_id"] = requestID
		}
		if tenantID, exists := c.Get("tenant_id"); exists {
			if tid, ok := tenantID.(uuid.UUID); ok {
				auditLog.TenantID = tid
			}
		} else {
			auditLog.TenantID = uuid.Nil
		}
		if userID, exists := c.Get("user_id"); exists {
			if uid, ok := userID.(uuid.UUID); ok {
				auditLog.UserID = &uid
			}
		}
		if len(c.Errors) > 0 {
			auditLog.Details["errors"] = c.Errors.String()
		}

		// 异步保存
		go func() {
			if err := db.Create(&auditLog).Error; err != nil {
				Logger.WithField("error", err).Error("Failed to save audit log")
			}
		}()
	}
}
