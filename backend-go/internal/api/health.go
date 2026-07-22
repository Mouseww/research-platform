package api

import (
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// HealthHandler 处理健康检查
type HealthHandler struct {
	db *gorm.DB
}

// NewHealthHandler 创建健康检查处理器
func NewHealthHandler(db *gorm.DB) *HealthHandler {
	return &HealthHandler{db: db}
}

// RegisterRoutes 注册健康检查路由
func (h *HealthHandler) RegisterRoutes(r gin.IRouter) {
	r.GET("/health", h.Health)
	r.GET("/health/ready", h.Ready)
	r.GET("/health/live", h.Live)
}

// HealthResponse 健康检查响应
type HealthResponse struct {
	Status    string                 `json:"status"`
	Timestamp string                 `json:"timestamp"`
	Version   string                 `json:"version"`
	Checks    map[string]CheckResult `json:"checks,omitempty"`
}

// CheckResult 单个检查结果
type CheckResult struct {
	Status  string `json:"status"`
	Message string `json:"message,omitempty"`
}

// Health 返回完整的健康状态（包括依赖检查）
func (h *HealthHandler) Health(c *gin.Context) {
	checks := make(map[string]CheckResult)

	// 检查数据库连接
	dbStatus := h.checkDatabase()
	checks["database"] = dbStatus

	// 总体状态：所有检查都通过才是 healthy
	overallStatus := "healthy"
	if dbStatus.Status != "healthy" {
		overallStatus = "unhealthy"
	}

	response := HealthResponse{
		Status:    overallStatus,
		Timestamp: time.Now().UTC().Format(time.RFC3339),
		Version:   "1.0.0",
		Checks:    checks,
	}

	statusCode := http.StatusOK
	if overallStatus == "unhealthy" {
		statusCode = http.StatusServiceUnavailable
	}

	c.JSON(statusCode, response)
}

// Ready 就绪检查（Kubernetes readiness probe）
// 检查应用是否准备好接收流量
func (h *HealthHandler) Ready(c *gin.Context) {
	// 检查数据库连接
	dbStatus := h.checkDatabase()

	if dbStatus.Status != "healthy" {
		c.JSON(http.StatusServiceUnavailable, HealthResponse{
			Status:    "not_ready",
			Timestamp: time.Now().UTC().Format(time.RFC3339),
			Checks: map[string]CheckResult{
				"database": dbStatus,
			},
		})
		return
	}

	c.JSON(http.StatusOK, HealthResponse{
		Status:    "ready",
		Timestamp: time.Now().UTC().Format(time.RFC3339),
	})
}

// Live 存活检查（Kubernetes liveness probe）
// 只检查应用进程是否存活，不检查依赖
func (h *HealthHandler) Live(c *gin.Context) {
	c.JSON(http.StatusOK, HealthResponse{
		Status:    "alive",
		Timestamp: time.Now().UTC().Format(time.RFC3339),
	})
}

// checkDatabase 检查数据库连接
func (h *HealthHandler) checkDatabase() CheckResult {
	sqlDB, err := h.db.DB()
	if err != nil {
		return CheckResult{
			Status:  "unhealthy",
			Message: "failed to get database connection: " + err.Error(),
		}
	}

	// Ping 数据库
	if err := sqlDB.Ping(); err != nil {
		return CheckResult{
			Status:  "unhealthy",
			Message: "database ping failed: " + err.Error(),
		}
	}

	// 检查连接池状态
	stats := sqlDB.Stats()
	if stats.OpenConnections == 0 {
		return CheckResult{
			Status:  "unhealthy",
			Message: "no open database connections",
		}
	}

	return CheckResult{
		Status:  "healthy",
		Message: "database connection is healthy",
	}
}
