package api

import (
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// MetricsHandler 处理 Prometheus 监控指标
type MetricsHandler struct {
	db *gorm.DB
}

// NewMetricsHandler 创建新的 metrics handler
func NewMetricsHandler(db *gorm.DB) *MetricsHandler {
	return &MetricsHandler{db: db}
}

// MetricsResponse 监控指标响应
type MetricsResponse struct {
	// HTTP 请求指标
	HTTPRequestsTotal       int64            `json:"http_requests_total"`
	HTTPRequestDuration     map[string]int64 `json:"http_request_duration_ms"`
	HTTPRequestsByStatus    map[int]int64    `json:"http_requests_by_status"`
	HTTPRequestsByEndpoint  map[string]int64 `json:"http_requests_by_endpoint"`

	// 数据库指标
	DBConnections           int              `json:"db_connections"`
	DBQueriesTotal          int64            `json:"db_queries_total"`
	DBQueryDuration         int64            `json:"db_query_duration_ms"`

	// 业务指标
	UsersTotal              int64            `json:"users_total"`
	AgentsTotal             int64            `json:"agents_total"`
	ConversationsTotal      int64            `json:"conversations_total"`
	ExperimentsTotal        int64            `json:"experiments_total"`
	ProjectsTotal           int64            `json:"projects_total"`

	// 系统指标
	UptimeSeconds           int64            `json:"uptime_seconds"`
	Timestamp               string           `json:"timestamp"`
}

var startTime = time.Now()

// GetMetrics handles GET /metrics
// @Summary Get Prometheus metrics
// @Description 返回 Prometheus 监控指标（JSON 格式）
// @Tags Monitoring
// @Produce json
// @Success 200 {object} MetricsResponse
// @Router /metrics [get]
func (h *MetricsHandler) GetMetrics(c *gin.Context) {
	metrics := MetricsResponse{
		Timestamp:     time.Now().UTC().Format(time.RFC3339),
		UptimeSeconds: int64(time.Since(startTime).Seconds()),
	}

	// 查询业务指标
	h.db.Table("users").Count(&metrics.UsersTotal)
	h.db.Table("agents").Count(&metrics.AgentsTotal)
	h.db.Table("conversations").Count(&metrics.ConversationsTotal)
	h.db.Table("experiments").Count(&metrics.ExperimentsTotal)
	h.db.Table("projects").Count(&metrics.ProjectsTotal)

	// HTTP 指标（简化版，实际应从中间件收集）
	metrics.HTTPRequestsTotal = 0
	metrics.HTTPRequestDuration = map[string]int64{
		"p50": 0,
		"p95": 0,
		"p99": 0,
	}
	metrics.HTTPRequestsByStatus = map[int]int64{
		200: 0,
		400: 0,
		401: 0,
		403: 0,
		404: 0,
		500: 0,
	}
	metrics.HTTPRequestsByEndpoint = map[string]int64{}

	// 数据库指标
	sqlDB, _ := h.db.DB()
	if sqlDB != nil {
		stats := sqlDB.Stats()
		metrics.DBConnections = stats.OpenConnections
	}

	c.JSON(200, metrics)
}

// GetMetricsText handles GET /metrics (text/plain for Prometheus scraping)
// @Summary Get Prometheus metrics in text format
// @Description 返回 Prometheus 文本格式监控指标
// @Tags Monitoring
// @Produce plain
// @Success 200 {string} string "Prometheus text format metrics"
// @Router /metrics [get]
func (h *MetricsHandler) GetMetricsText(c *gin.Context) {
	metrics := MetricsResponse{
		Timestamp:     time.Now().UTC().Format(time.RFC3339),
		UptimeSeconds: int64(time.Since(startTime).Seconds()),
	}

	// 查询业务指标
	h.db.Table("users").Count(&metrics.UsersTotal)
	h.db.Table("agents").Count(&metrics.AgentsTotal)
	h.db.Table("conversations").Count(&metrics.ConversationsTotal)
	h.db.Table("experiments").Count(&metrics.ExperimentsTotal)
	h.db.Table("projects").Count(&metrics.ProjectsTotal)

	// 数据库指标
	dbConns := 0
	sqlDB, _ := h.db.DB()
	if sqlDB != nil {
		stats := sqlDB.Stats()
		dbConns = stats.OpenConnections
	}

	// 生成 Prometheus 文本格式
	output := `# HELP research_platform_uptime_seconds System uptime in seconds
# TYPE research_platform_uptime_seconds counter
research_platform_uptime_seconds ` + formatInt64(metrics.UptimeSeconds) + `

# HELP research_platform_users_total Total number of users
# TYPE research_platform_users_total gauge
research_platform_users_total ` + formatInt64(metrics.UsersTotal) + `

# HELP research_platform_agents_total Total number of agents
# TYPE research_platform_agents_total gauge
research_platform_agents_total ` + formatInt64(metrics.AgentsTotal) + `

# HELP research_platform_conversations_total Total number of conversations
# TYPE research_platform_conversations_total gauge
research_platform_conversations_total ` + formatInt64(metrics.ConversationsTotal) + `

# HELP research_platform_experiments_total Total number of experiments
# TYPE research_platform_experiments_total gauge
research_platform_experiments_total ` + formatInt64(metrics.ExperimentsTotal) + `

# HELP research_platform_projects_total Total number of projects
# TYPE research_platform_projects_total gauge
research_platform_projects_total ` + formatInt64(metrics.ProjectsTotal) + `

# HELP research_platform_db_connections Current database connections
# TYPE research_platform_db_connections gauge
research_platform_db_connections ` + formatInt(dbConns) + `
`

	c.String(200, output)
}

// RegisterRoutes 注册路由
func (h *MetricsHandler) RegisterRoutes(r gin.IRouter) {
	r.GET("/metrics", func(c *gin.Context) {
		// 根据 Accept header 返回不同格式
		accept := c.GetHeader("Accept")
		if accept == "application/json" {
			h.GetMetrics(c)
		} else {
			h.GetMetricsText(c)
		}
	})
}

// 辅助函数
func formatInt64(n int64) string {
	return formatInt(int(n))
}

func formatInt(n int) string {
	if n == 0 {
		return "0"
	}
	s := ""
	negative := n < 0
	if negative {
		n = -n
	}
	for n > 0 {
		s = string(rune('0'+(n%10))) + s
		n /= 10
	}
	if negative {
		s = "-" + s
	}
	return s
}
