package api

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"strings"
	"time"

	"research-platform/backend/internal/crypto"
	"research-platform/backend/internal/middleware"
	"research-platform/backend/internal/models"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

// LLMGatewayHandler exposes OpenAI-compatible endpoints backed by platform Providers.
// Agents / Runtime should point base_url here (e.g. http://backend:8000/v1).
type LLMGatewayHandler struct {
	db        *gorm.DB
	jwtSecret string
}

func NewLLMGatewayHandler(db *gorm.DB, jwtSecret string) *LLMGatewayHandler {
	return &LLMGatewayHandler{db: db, jwtSecret: jwtSecret}
}

// RegisterRoutes mounts OpenAI-compatible routes under /v1
func (h *LLMGatewayHandler) RegisterRoutes(r gin.IRouter) {
	v1 := r.Group("/v1")
	v1.Use(h.authMiddleware())
	{
		v1.GET("/models", h.ListModels)
		v1.POST("/chat/completions", h.ChatCompletions)
	}
}

// authMiddleware accepts either:
// 1) Authorization: Bearer <platform JWT>
// 2) Authorization: Bearer <LLM_GATEWAY_KEY>  (service-to-service from Agent Runtime)
func (h *LLMGatewayHandler) authMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		authHeader := c.GetHeader("Authorization")
		if authHeader == "" {
			c.JSON(http.StatusUnauthorized, gin.H{
				"error": map[string]interface{}{
					"message": "Authorization header required",
					"type":    "invalid_request_error",
					"code":    "missing_authorization",
				},
			})
			c.Abort()
			return
		}

		tokenString := strings.TrimPrefix(authHeader, "Bearer ")
		if tokenString == authHeader || tokenString == "" {
			c.JSON(http.StatusUnauthorized, gin.H{
				"error": map[string]interface{}{
					"message": "Bearer token required",
					"type":    "invalid_request_error",
					"code":    "invalid_authorization",
				},
			})
			c.Abort()
			return
		}

		// Internal gateway key (preferred for Agent Runtime)
		gatewayKey := os.Getenv("LLM_GATEWAY_KEY")
		if gatewayKey != "" && tokenString == gatewayKey {
			c.Set("auth_mode", "gateway_key")
			c.Set("role", "service")
			c.Next()
			return
		}

		// Platform JWT
		claims := &middleware.Claims{}
		token, err := jwt.ParseWithClaims(tokenString, claims, func(token *jwt.Token) (interface{}, error) {
			return []byte(h.jwtSecret), nil
		})
		if err != nil || !token.Valid {
			c.JSON(http.StatusUnauthorized, gin.H{
				"error": map[string]interface{}{
					"message": "Invalid API key or token",
					"type":    "invalid_request_error",
					"code":    "invalid_api_key",
				},
			})
			c.Abort()
			return
		}

		c.Set("auth_mode", "jwt")
		c.Set("user_id", claims.UserID)
		c.Set("tenant_id", claims.TenantID)
		c.Set("role", claims.Role)
		c.Next()
	}
}

// ListModels - GET /v1/models
func (h *LLMGatewayHandler) ListModels(c *gin.Context) {
	providers, err := h.loadEnabledProviders(c)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": map[string]interface{}{
				"message": err.Error(),
				"type":    "server_error",
			},
		})
		return
	}

	now := time.Now().Unix()
	seen := map[string]bool{}
	data := make([]map[string]interface{}, 0)

	for _, p := range providers {
		for _, model := range p.AvailableModels {
			if model == "" || seen[model] {
				continue
			}
			seen[model] = true
			data = append(data, map[string]interface{}{
				"id":       model,
				"object":   "model",
				"created":  now,
				"owned_by": p.Name,
			})
		}
	}

	// Always include known defaults if empty
	if len(data) == 0 {
		for _, model := range []string{"claude-sonnet-4.5", "claude-haiku-4.5", "gpt-4o", "gpt-4o-mini"} {
			data = append(data, map[string]interface{}{
				"id":       model,
				"object":   "model",
				"created":  now,
				"owned_by": "research-platform",
			})
		}
	}

	c.JSON(http.StatusOK, gin.H{
		"object": "list",
		"data":   data,
	})
}

// ChatCompletions - POST /v1/chat/completions
// OpenAI-compatible proxy. Optional platform extension field: provider_id
func (h *LLMGatewayHandler) ChatCompletions(c *gin.Context) {
	raw, err := io.ReadAll(c.Request.Body)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": map[string]interface{}{
				"message": "failed to read request body",
				"type":    "invalid_request_error",
			},
		})
		return
	}

	var body map[string]interface{}
	if err := json.Unmarshal(raw, &body); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": map[string]interface{}{
				"message": "invalid JSON body",
				"type":    "invalid_request_error",
			},
		})
		return
	}

	model, _ := body["model"].(string)
	if model == "" {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": map[string]interface{}{
				"message": "model is required",
				"type":    "invalid_request_error",
				"code":    "missing_model",
			},
		})
		return
	}

	// Platform extension: prefer explicit provider_id
	providerIDStr, _ := body["provider_id"].(string)
	delete(body, "provider_id")

	// Also accept X-Provider-ID header
	if providerIDStr == "" {
		providerIDStr = c.GetHeader("X-Provider-ID")
	}

	provider, err := h.resolveProvider(c, providerIDStr, model)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": map[string]interface{}{
				"message": err.Error(),
				"type":    "invalid_request_error",
				"code":    "provider_not_found",
			},
		})
		return
	}

	apiKey, err := crypto.Decrypt(provider.APIKey)
	if err != nil || apiKey == "" {
		apiKey = provider.APIKey
	}
	if apiKey == "" {
		c.JSON(http.StatusBadGateway, gin.H{
			"error": map[string]interface{}{
				"message": "upstream provider has empty API key",
				"type":    "server_error",
			},
		})
		return
	}

	upstreamURL, err := buildUpstreamChatURL(provider)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": map[string]interface{}{
				"message": err.Error(),
				"type":    "invalid_request_error",
			},
		})
		return
	}

	// Ensure model is set (may remap later)
	body["model"] = model

	forwardBody, err := json.Marshal(body)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": map[string]interface{}{
				"message": "failed to encode upstream request",
				"type":    "server_error",
			},
		})
		return
	}

	stream, _ := body["stream"].(bool)

	req, err := http.NewRequestWithContext(c.Request.Context(), http.MethodPost, upstreamURL, bytes.NewReader(forwardBody))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": map[string]interface{}{
				"message": "failed to create upstream request",
				"type":    "server_error",
			},
		})
		return
	}

	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+apiKey)
	// Some OpenAI-compatible gateways also accept x-api-key
	req.Header.Set("x-api-key", apiKey)
	if stream {
		req.Header.Set("Accept", "text/event-stream")
	}

	client := &http.Client{Timeout: 120 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		c.JSON(http.StatusBadGateway, gin.H{
			"error": map[string]interface{}{
				"message": fmt.Sprintf("upstream request failed: %v", err),
				"type":    "server_error",
				"code":    "upstream_error",
			},
		})
		return
	}
	defer resp.Body.Close()

	// Stream passthrough
	if stream || strings.Contains(resp.Header.Get("Content-Type"), "text/event-stream") {
		for k, vals := range resp.Header {
			for _, v := range vals {
				c.Writer.Header().Add(k, v)
			}
		}
		c.Status(resp.StatusCode)
		flusher, ok := c.Writer.(http.Flusher)
		if !ok {
			bodyBytes, _ := io.ReadAll(resp.Body)
			c.Data(resp.StatusCode, resp.Header.Get("Content-Type"), bodyBytes)
			return
		}
		buf := make([]byte, 4096)
		for {
			n, readErr := resp.Body.Read(buf)
			if n > 0 {
				if _, writeErr := c.Writer.Write(buf[:n]); writeErr != nil {
					return
				}
				flusher.Flush()
			}
			if readErr != nil {
				break
			}
		}
		return
	}

	respBody, err := io.ReadAll(resp.Body)
	if err != nil {
		c.JSON(http.StatusBadGateway, gin.H{
			"error": map[string]interface{}{
				"message": "failed to read upstream response",
				"type":    "server_error",
			},
		})
		return
	}

	// Pass through status + body (OpenAI error format preserved when possible)
	contentType := resp.Header.Get("Content-Type")
	if contentType == "" {
		contentType = "application/json"
	}
	c.Data(resp.StatusCode, contentType, respBody)
}

func (h *LLMGatewayHandler) loadEnabledProviders(c *gin.Context) ([]models.Provider, error) {
	var providers []models.Provider
	q := h.db.Where("enabled = ?", true)

	// Scope to tenant when JWT auth is used
	if tenantID, ok := c.Get("tenant_id"); ok {
		if tid, ok2 := tenantID.(uuid.UUID); ok2 && tid != uuid.Nil {
			q = q.Where("tenant_id = ?", tid)
		}
	}

	if err := q.Order("updated_at DESC").Find(&providers).Error; err != nil {
		return nil, fmt.Errorf("failed to load providers: %w", err)
	}
	return providers, nil
}

func (h *LLMGatewayHandler) resolveProvider(c *gin.Context, providerIDStr, model string) (*models.Provider, error) {
	// 1) Explicit provider_id
	if providerIDStr != "" {
		pid, err := uuid.Parse(providerIDStr)
		if err != nil {
			return nil, fmt.Errorf("invalid provider_id")
		}
		var p models.Provider
		q := h.db.Where("id = ? AND enabled = ?", pid, true)
		if tenantID, ok := c.Get("tenant_id"); ok {
			if tid, ok2 := tenantID.(uuid.UUID); ok2 && tid != uuid.Nil {
				q = q.Where("tenant_id = ?", tid)
			}
		}
		if err := q.First(&p).Error; err != nil {
			return nil, fmt.Errorf("provider %s not found or disabled", providerIDStr)
		}
		return &p, nil
	}

	providers, err := h.loadEnabledProviders(c)
	if err != nil {
		return nil, err
	}
	if len(providers) == 0 {
		return nil, fmt.Errorf("no enabled providers configured")
	}

	// 2) Match model against available_models
	for i := range providers {
		for _, m := range providers[i].AvailableModels {
			if m == model {
				return &providers[i], nil
			}
		}
	}

	// 3) Prefer named production providers (Hakimi / non-test)
	for i := range providers {
		name := strings.ToLower(providers[i].Name)
		if strings.Contains(name, "hakimi") || strings.Contains(name, "router") || strings.Contains(name, "platform") {
			if providers[i].BaseURL != "" && providers[i].APIKey != "" {
				return &providers[i], nil
			}
		}
	}

	// 4) First enabled provider with base_url + key
	for i := range providers {
		if providers[i].BaseURL != "" && providers[i].APIKey != "" {
			return &providers[i], nil
		}
	}

	return &providers[0], nil
}

func buildUpstreamChatURL(p *models.Provider) (string, error) {
	base := strings.TrimSpace(p.BaseURL)
	if base == "" {
		base = getDefaultBaseURL(p.Type)
	}
	if base == "" {
		return "", fmt.Errorf("provider %s has empty base_url", p.Name)
	}

	base = strings.TrimRight(base, "/")

	// Already full path
	if strings.HasSuffix(base, "/chat/completions") {
		return base, nil
	}

	// OpenAI-compatible: ensure /v1/chat/completions
	if strings.HasSuffix(base, "/v1") {
		return base + "/chat/completions", nil
	}

	// Anthropic native messages API (if someone stores anthropic base)
	if p.Type == models.ProviderTypeAnthropic && !strings.Contains(base, "openai") {
		// For now still try OpenAI-compat path; many proxies expose /v1/chat/completions
		// even for Claude models.
	}

	return base + "/v1/chat/completions", nil
}
