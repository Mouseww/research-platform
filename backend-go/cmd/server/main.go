package main
import (
	"context"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"research-platform/backend/internal/api"
	"research-platform/backend/internal/config"
	"research-platform/backend/internal/crypto"
	"research-platform/backend/internal/db"
	"research-platform/backend/internal/errors"
	"research-platform/backend/internal/middleware"
	"research-platform/backend/internal/storage"

	"github.com/gin-gonic/gin"
	"github.com/sirupsen/logrus"
)

func main() {
	// 加载配置
	cfg, err := config.Load()
	if err != nil {
		logrus.Fatalf("Failed to load config: %v", err)
	}

	// 初始化加密模块（可选）
	if err := crypto.InitEncryption(); err != nil {
		logrus.Warnf("WARNING: Encryption not configured: %v. API keys will be stored in plaintext.", err)
	} else {
		logrus.Info("Encryption initialized successfully")
	}

	// 连接数据库
	database, err := db.Connect(cfg.DatabaseURL)
	if err != nil {
		logrus.Fatalf("Failed to connect to database: %v", err)
	}

	// 自动迁移
	if err := db.AutoMigrate(database); err != nil {
		logrus.Fatalf("Failed to migrate database: %v", err)
	}

	// 初始化 SeaweedFS 客户端
	seaweedClient := storage.NewSeaweedFSClient(
		"http://research-seaweedfs-master:9333", // Master URL
		"http://research-seaweedfs-filer:8888",  // Filer URL
		"",                                       // S3 Endpoint (可选)
		"",                                       // Access Key (可选)
		"",                                       // Secret Key (可选)
	)

	// 创建 Gin 实例（不使用 Default，避免默认日志中间件）
	gin.SetMode(gin.ReleaseMode) // 生产模式
	r := gin.New()

	// 配置可信代理 - 生产环境安全设置
	// 如果在反向代理 (nginx/traefik) 后运行，设置为代理的 IP
	// 如果直接暴露，设置为 nil 禁用代理头信任
	_ = r.SetTrustedProxies([]string{"127.0.0.1", "::1"}) // 仅信任本地代理

	// 中间件
	r.Use(errors.RecoveryMiddleware())     // 自定义 Panic 恢复和错误处理
	r.Use(middleware.RequestLogger())      // 结构化日志
	r.Use(middleware.CORS())
	r.Use(middleware.RateLimit(100, 200)) // 每秒 100 请求，突发 200
	
	// 审计日志中间件（排除健康检查和 metrics）
	auditConfig := middleware.AuditConfig{
		Enabled: true,
		ExcludePaths: []string{
			"/health",
			"/metrics",
			"/api/v1/health",
		},
		IncludeStatuses: []int{}, // 空数组 = 记录所有状态码
	}
	r.Use(middleware.ConditionalAuditMiddleware(database, auditConfig))

	// 健康检查 (不需要认证)
	healthHandler := api.NewHealthHandler(database)
	healthHandler.RegisterRoutes(r)

	// Prometheus metrics (不需要认证)
	metricsHandler := api.NewMetricsHandler(database)
	metricsHandler.RegisterRoutes(r)

	// API 路由
	v1 := r.Group("/api/v1")
	{
		// Auth
		authHandler := api.NewAuthHandler(database, cfg.JWTSecret)
		authHandler.RegisterRoutes(v1)

		// Projects
		projectHandler := api.NewProjectHandler(database, cfg.JWTSecret)
		projectHandler.RegisterRoutes(v1)

		// Agents (需要认证)
		agentsHandler := api.NewAgentsHandler(database)
		agents := v1.Group("/agents")
		agents.Use(middleware.JWTAuth(cfg.JWTSecret))
		agentsHandler.RegisterRoutes(agents)

		// Users (需要认证)
		usersHandler := api.NewUsersHandler(database)
		users := v1.Group("/users")
		users.Use(middleware.JWTAuth(cfg.JWTSecret))
		usersHandler.RegisterRoutes(users)

		// Team space (tenant overview + members)
		team := v1.Group("/team")
		team.Use(middleware.JWTAuth(cfg.JWTSecret))
		usersHandler.RegisterTeamRoutes(team)

		// Files (需要认证)
		filesHandler := api.NewFilesHandler(database, seaweedClient)
		files := v1.Group("/files")
		files.Use(middleware.JWTAuth(cfg.JWTSecret))
		filesHandler.RegisterRoutes(files)

		// Experiments (需要认证)
		experimentsHandler := api.NewExperimentsHandler(database)
		experiments := v1.Group("/experiments")
		experiments.Use(middleware.JWTAuth(cfg.JWTSecret))
		experimentsHandler.RegisterRoutes(experiments)

		// Onboarding
		onboardingHandler := api.NewOnboardingHandler(database, seaweedClient)
		onboarding := v1.Group("/onboarding")
		onboarding.Use(middleware.JWTAuth(cfg.JWTSecret))
		{
			onboarding.POST("/complete", onboardingHandler.Complete)
		}

		// Agent Chat (需要认证)
		agentHandler := api.NewAgentHandler(database)
		agent := v1.Group("/agent")
		agent.Use(middleware.JWTAuth(cfg.JWTSecret))
		{
			agent.POST("/chat", agentHandler.Chat)
			agent.GET("/sessions", agentHandler.ListSessions)
		}

		// Providers (需要认证)
		providersHandler := api.NewProvidersHandler(database)
		providers := v1.Group("/providers")
		providers.Use(middleware.JWTAuth(cfg.JWTSecret))
		{
			providersHandler.RegisterRoutes(providers)
		}

		// OpenScience Skills (需要认证) — 代理到 agent-runtime
		skillsHandler := api.NewSkillsHandler()
		skills := v1.Group("/skills")
		skills.Use(middleware.JWTAuth(cfg.JWTSecret))
		skillsHandler.RegisterRoutes(skills)

		// Conversations (需要认证)
		conversationsHandler := api.NewConversationsHandler(database, cfg.JWTSecret)
		conversations := v1.Group("")
		conversations.Use(middleware.JWTAuth(cfg.JWTSecret))
		conversationsHandler.RegisterRoutes(conversations)

		// Database Management (需要认证)
		databaseHandler := api.NewDatabaseHandler(database)
		databaseGroup := v1.Group("/database")
		databaseGroup.Use(middleware.JWTAuth(cfg.JWTSecret))
		{
			databaseGroup.GET("/tables", databaseHandler.GetDatabaseTables)
			databaseGroup.GET("/health", databaseHandler.GetDatabaseHealth)
			databaseGroup.POST("/vacuum", databaseHandler.VacuumDatabase)
		}
	}

	// OpenAI-compatible LLM Gateway (platform exit)
	// Agents / Runtime should call http://backend:8000/v1/*
	// Auth: JWT Bearer or LLM_GATEWAY_KEY
	llmGateway := api.NewLLMGatewayHandler(database, cfg.JWTSecret)
	llmGateway.RegisterRoutes(r)

	// 启动服务器
	logrus.Infof("Server starting on port %s", cfg.ServerPort)
	
	// 创建 HTTP 服务器
	srv := &http.Server{
		Addr:    ":" + cfg.ServerPort,
		Handler: r,
	}

	// 在 goroutine 中启动服务器
	go func() {
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			logrus.Fatalf("Failed to start server: %v", err)
		}
	}()

	// 等待中断信号以优雅关闭服务器
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit
	logrus.Info("Shutting down server...")

	// 设置 5 秒的超时时间用于关闭
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	if err := srv.Shutdown(ctx); err != nil {
		logrus.Fatalf("Server forced to shutdown: %v", err)
	}

	logrus.Info("Server exited gracefully")
}
