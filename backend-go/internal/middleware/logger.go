package middleware

import (
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/sirupsen/logrus"
)

// 全局日志实例
var Logger = logrus.New()

func init() {
	// 配置 logrus
	Logger.SetFormatter(&logrus.JSONFormatter{
		TimestampFormat: time.RFC3339,
		FieldMap: logrus.FieldMap{
			logrus.FieldKeyTime:  "timestamp",
			logrus.FieldKeyLevel: "level",
			logrus.FieldKeyMsg:   "message",
		},
	})
	Logger.SetLevel(logrus.InfoLevel)
}

// RequestLogger 结构化日志中间件
// 记录每个请求的详细信息，包括：
// - 请求 ID (X-Request-ID)
// - 请求方法和路径
// - 响应状态码
// - 响应时间
// - 客户端 IP
// - User Agent
func RequestLogger() gin.HandlerFunc {
	return func(c *gin.Context) {
		// 开始时间
		startTime := time.Now()

		// 生成或获取请求 ID
		requestID := c.GetHeader("X-Request-ID")
		if requestID == "" {
			requestID = uuid.New().String()
		}
		c.Set("request_id", requestID)
		c.Header("X-Request-ID", requestID)

		// 处理请求
		c.Next()

		// 计算响应时间
		duration := time.Since(startTime)

		// 结构化日志
		entry := Logger.WithFields(logrus.Fields{
			"request_id":   requestID,
			"method":       c.Request.Method,
			"path":         c.Request.URL.Path,
			"query":        c.Request.URL.RawQuery,
			"status":       c.Writer.Status(),
			"duration_ms":  duration.Milliseconds(),
			"client_ip":    c.ClientIP(),
			"user_agent":   c.Request.UserAgent(),
			"content_type": c.ContentType(),
		})

		// 添加用户信息（如果已认证）
		if userID, exists := c.Get("user_id"); exists {
			entry = entry.WithField("user_id", userID)
		}
		if tenantID, exists := c.Get("tenant_id"); exists {
			entry = entry.WithField("tenant_id", tenantID)
		}

		// 根据状态码选择日志级别
		statusCode := c.Writer.Status()
		switch {
		case statusCode >= 500:
			entry.Error("Server error")
		case statusCode >= 400:
			entry.Warn("Client error")
		case statusCode >= 300:
			entry.Info("Redirection")
		default:
			entry.Info("Success")
		}

		// 如果有错误，记录错误详情
		if len(c.Errors) > 0 {
			entry.WithField("errors", c.Errors.Errors()).Error("Request completed with errors")
		}
	}
}

// LogError 记录错误日志
func LogError(c *gin.Context, err error, message string) {
	requestID, _ := c.Get("request_id")
	Logger.WithFields(logrus.Fields{
		"request_id": requestID,
		"error":      err.Error(),
		"path":       c.Request.URL.Path,
		"method":     c.Request.Method,
	}).Error(message)
}

// LogInfo 记录信息日志
func LogInfo(c *gin.Context, message string, fields map[string]interface{}) {
	requestID, _ := c.Get("request_id")
	entry := Logger.WithFields(logrus.Fields{
		"request_id": requestID,
		"path":       c.Request.URL.Path,
		"method":     c.Request.Method,
	})
	
	for k, v := range fields {
		entry = entry.WithField(k, v)
	}
	
	entry.Info(message)
}

// LogWarn 记录警告日志
func LogWarn(c *gin.Context, message string, fields map[string]interface{}) {
	requestID, _ := c.Get("request_id")
	entry := Logger.WithFields(logrus.Fields{
		"request_id": requestID,
		"path":       c.Request.URL.Path,
		"method":     c.Request.Method,
	})
	
	for k, v := range fields {
		entry = entry.WithField(k, v)
	}
	
	entry.Warn(message)
}
