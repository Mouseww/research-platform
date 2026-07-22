package errors

import (
	"fmt"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/sirupsen/logrus"
)

// ErrorCode 定义错误代码
type ErrorCode string

const (
	// 客户端错误 (4xx)
	ErrBadRequest      ErrorCode = "BAD_REQUEST"
	ErrUnauthorized    ErrorCode = "UNAUTHORIZED"
	ErrForbidden       ErrorCode = "FORBIDDEN"
	ErrNotFound        ErrorCode = "NOT_FOUND"
	ErrConflict        ErrorCode = "CONFLICT"
	ErrValidation      ErrorCode = "VALIDATION_ERROR"
	ErrRateLimit       ErrorCode = "RATE_LIMIT_EXCEEDED"
	ErrPayloadTooLarge ErrorCode = "PAYLOAD_TOO_LARGE"

	// 服务端错误 (5xx)
	ErrInternal           ErrorCode = "INTERNAL_ERROR"
	ErrDatabase           ErrorCode = "DATABASE_ERROR"
	ErrExternal           ErrorCode = "EXTERNAL_SERVICE_ERROR"
	ErrNotImplemented     ErrorCode = "NOT_IMPLEMENTED"
	ErrServiceUnavailable ErrorCode = "SERVICE_UNAVAILABLE"
)

// AppError 应用程序错误
type AppError struct {
	Code       ErrorCode   `json:"code"`
	Message    string      `json:"message"`
	Details    interface{} `json:"details,omitempty"`
	StatusCode int         `json:"-"`
	Err        error       `json:"-"`
}

// Error 实现 error 接口
func (e *AppError) Error() string {
	if e.Err != nil {
		return fmt.Sprintf("%s: %s (%v)", e.Code, e.Message, e.Err)
	}
	return fmt.Sprintf("%s: %s", e.Code, e.Message)
}

// Unwrap 支持 errors.Unwrap
func (e *AppError) Unwrap() error {
	return e.Err
}

// 创建错误的辅助函数

// NewBadRequest 创建 400 错误
func NewBadRequest(message string, details interface{}) *AppError {
	return &AppError{
		Code:       ErrBadRequest,
		Message:    message,
		Details:    details,
		StatusCode: http.StatusBadRequest,
	}
}

// NewUnauthorized 创建 401 错误
func NewUnauthorized(message string) *AppError {
	return &AppError{
		Code:       ErrUnauthorized,
		Message:    message,
		StatusCode: http.StatusUnauthorized,
	}
}

// NewForbidden 创建 403 错误
func NewForbidden(message string) *AppError {
	return &AppError{
		Code:       ErrForbidden,
		Message:    message,
		StatusCode: http.StatusForbidden,
	}
}

// NewNotFound 创建 404 错误
func NewNotFound(resource string) *AppError {
	return &AppError{
		Code:       ErrNotFound,
		Message:    fmt.Sprintf("%s not found", resource),
		StatusCode: http.StatusNotFound,
	}
}

// NewConflict 创建 409 错误
func NewConflict(message string, details interface{}) *AppError {
	return &AppError{
		Code:       ErrConflict,
		Message:    message,
		Details:    details,
		StatusCode: http.StatusConflict,
	}
}

// NewValidationError 创建验证错误
func NewValidationError(message string, details interface{}) *AppError {
	return &AppError{
		Code:       ErrValidation,
		Message:    message,
		Details:    details,
		StatusCode: http.StatusBadRequest,
	}
}

// NewInternalError 创建 500 错误
func NewInternalError(message string, err error) *AppError {
	return &AppError{
		Code:       ErrInternal,
		Message:    message,
		Err:        err,
		StatusCode: http.StatusInternalServerError,
	}
}

// NewDatabaseError 创建数据库错误
func NewDatabaseError(operation string, err error) *AppError {
	return &AppError{
		Code:       ErrDatabase,
		Message:    fmt.Sprintf("Database %s failed", operation),
		Err:        err,
		StatusCode: http.StatusInternalServerError,
	}
}

// NewExternalError 创建外部服务错误
func NewExternalError(service string, err error) *AppError {
	return &AppError{
		Code:       ErrExternal,
		Message:    fmt.Sprintf("External service %s failed", service),
		Err:        err,
		StatusCode: http.StatusBadGateway,
	}
}

// ErrorResponse 统一错误响应格式
type ErrorResponse struct {
	Success   bool        `json:"success"`
	Error     ErrorCode   `json:"error"`
	Message   string      `json:"message"`
	Details   interface{} `json:"details,omitempty"`
	RequestID string      `json:"request_id,omitempty"`
	Timestamp string      `json:"timestamp"`
}

// RespondWithError 发送错误响应
func RespondWithError(c *gin.Context, err error) {
	// 获取请求 ID
	requestID, _ := c.Get("request_id")

	var appErr *AppError
	switch e := err.(type) {
	case *AppError:
		appErr = e
	default:
		// 未知错误，包装为内部错误
		appErr = NewInternalError("An unexpected error occurred", err)
	}

	// 记录错误日志
	logFields := logrus.Fields{
		"error_code": appErr.Code,
		"status":     appErr.StatusCode,
		"path":       c.Request.URL.Path,
		"method":     c.Request.Method,
	}

	if reqID, ok := requestID.(string); ok {
		logFields["request_id"] = reqID
	}

	if userID, exists := c.Get("user_id"); exists {
		logFields["user_id"] = userID
	}

	// 5xx 错误记录完整堆栈
	if appErr.StatusCode >= 500 {
		if appErr.Err != nil {
			logrus.WithFields(logFields).WithError(appErr.Err).Error(appErr.Message)
		} else {
			logrus.WithFields(logFields).Error(appErr.Message)
		}
	} else {
		logrus.WithFields(logFields).Warn(appErr.Message)
	}

	// 构建响应
	response := ErrorResponse{
		Success:   false,
		Error:     appErr.Code,
		Message:   appErr.Message,
		Details:   appErr.Details,
		Timestamp: fmt.Sprintf("%d", c.Request.Context().Value("timestamp")),
	}

	if reqID, ok := requestID.(string); ok {
		response.RequestID = reqID
	}

	// 生产环境不暴露内部错误细节
	if appErr.StatusCode >= 500 {
		response.Message = "An internal error occurred. Please try again later."
		response.Details = nil
	}

	c.JSON(appErr.StatusCode, response)
}

// RecoveryMiddleware 捕获 panic 并转换为错误响应
func RecoveryMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		defer func() {
			if r := recover(); r != nil {
				// 记录 panic
				requestID, _ := c.Get("request_id")
				logrus.WithFields(logrus.Fields{
					"panic":      r,
					"request_id": requestID,
					"path":       c.Request.URL.Path,
					"method":     c.Request.Method,
				}).Error("Panic recovered")

				// 返回 500 错误
				err := NewInternalError("Server panic", fmt.Errorf("%v", r))
				RespondWithError(c, err)

				c.Abort()
			}
		}()

		c.Next()
	}
}
