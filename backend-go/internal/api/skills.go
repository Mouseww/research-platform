package api

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
)

// SkillsHandler proxies OpenScience skill management to Agent Runtime.
// Skills live in /openscience/backend/cli/skills; platform manages enable/disable
// and agent binding — it does NOT reimplement the skill engine.
type SkillsHandler struct {
	runtimeURL string
	client     *http.Client
}

func NewSkillsHandler() *SkillsHandler {
	url := os.Getenv("OPENSCIENCE_URL")
	if url == "" {
		url = "http://agent-runtime:3001"
	}
	return &SkillsHandler{
		runtimeURL: strings.TrimRight(url, "/"),
		client: &http.Client{
			Timeout: 60 * time.Second,
		},
	}
}

func (h *SkillsHandler) RegisterRoutes(rg *gin.RouterGroup) {
	rg.GET("", h.ListSkills)
	rg.GET("/:name", h.GetSkill)
	rg.PUT("/:name", h.UpdateSkill)
	rg.POST("/batch", h.BatchUpdate)
	rg.POST("/reload", h.Reload)
}

func (h *SkillsHandler) proxy(c *gin.Context, method, path string, body io.Reader) {
	url := h.runtimeURL + path
	// forward query string
	if q := c.Request.URL.RawQuery; q != "" {
		if strings.Contains(url, "?") {
			url += "&" + q
		} else {
			url += "?" + q
		}
	}

	req, err := http.NewRequest(method, url, body)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}

	resp, err := h.client.Do(req)
	if err != nil {
		c.JSON(http.StatusBadGateway, gin.H{
			"error":   "Failed to reach agent-runtime skills API",
			"detail":  err.Error(),
			"runtime": h.runtimeURL,
		})
		return
	}
	defer resp.Body.Close()

	data, err := io.ReadAll(resp.Body)
	if err != nil {
		c.JSON(http.StatusBadGateway, gin.H{"error": "Failed to read runtime response"})
		return
	}

	// Pass through JSON as-is when possible
	c.Data(resp.StatusCode, "application/json", data)
}

// ListSkills GET /api/v1/skills
func (h *SkillsHandler) ListSkills(c *gin.Context) {
	h.proxy(c, http.MethodGet, "/api/skills", nil)
}

// GetSkill GET /api/v1/skills/:name
func (h *SkillsHandler) GetSkill(c *gin.Context) {
	name := c.Param("name")
	h.proxy(c, http.MethodGet, "/api/skills/"+name, nil)
}

// UpdateSkill PUT /api/v1/skills/:name  body: {enabled: bool}
func (h *SkillsHandler) UpdateSkill(c *gin.Context) {
	name := c.Param("name")
	body, err := io.ReadAll(c.Request.Body)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid body"})
		return
	}
	// validate quickly
	var req struct {
		Enabled *bool `json:"enabled"`
	}
	if err := json.Unmarshal(body, &req); err != nil || req.Enabled == nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "enabled boolean required"})
		return
	}
	h.proxy(c, http.MethodPut, "/api/skills/"+name, strings.NewReader(string(body)))
}

// BatchUpdate POST /api/v1/skills/batch  {names:[], enabled:bool}
func (h *SkillsHandler) BatchUpdate(c *gin.Context) {
	body, err := io.ReadAll(c.Request.Body)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid body"})
		return
	}
	h.proxy(c, http.MethodPost, "/api/skills/batch", strings.NewReader(string(body)))
}

// Reload POST /api/v1/skills/reload
func (h *SkillsHandler) Reload(c *gin.Context) {
	h.proxy(c, http.MethodPost, "/api/skills/reload", nil)
}

// Helper for other handlers (unused export for future)
func (h *SkillsHandler) RuntimeURL() string {
	return h.runtimeURL
}

// Ensure unused import doesn't break if fmt used for errors later
var _ = fmt.Sprintf
