package api

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/stretchr/testify/assert"
	"gorm.io/driver/sqlite"
	"gorm.io/gorm"

	"research-platform/backend/internal/models"
)

// Test UUIDs
var (
	testTenant1ID = uuid.MustParse("00000000-0000-0000-0000-000000000001")
	testTenant2ID = uuid.MustParse("00000000-0000-0000-0000-000000000002")
)

func setupTestDB() *gorm.DB {
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	if err != nil {
		panic("failed to connect database")
	}

	// Auto migrate the schema
	db.AutoMigrate(&models.Agent{})

	return db
}

func setupTestRouter(db *gorm.DB) *gin.Engine {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	
	handler := NewAgentsHandler(db)
	
	// Simulate JWT middleware by setting tenant_id
	r.Use(func(c *gin.Context) {
		c.Set("tenant_id", testTenant1ID)
		c.Next()
	})
	
	agents := r.Group("/api/v1/agents")
	handler.RegisterRoutes(agents)
	
	return r
}

func TestCreateAgent(t *testing.T) {
	db := setupTestDB()
	router := setupTestRouter(db)

	reqBody := models.CreateAgentRequest{
		Name:        "Test Agent",
		Type:        "general",
		Description: "A test agent",
		Model:       "gpt-4",
		Temperature: 0.7,
		MaxTokens:   2000,
	}

	body, _ := json.Marshal(reqBody)
	req, _ := http.NewRequest("POST", "/api/v1/agents", bytes.NewBuffer(body))
	req.Header.Set("Content-Type", "application/json")

	w := httptest.NewRecorder()
	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusCreated, w.Code)

	var response map[string]interface{}
	json.Unmarshal(w.Body.Bytes(), &response)

	assert.Contains(t, response, "data")
	data := response["data"].(map[string]interface{})
	assert.Equal(t, "Test Agent", data["name"])
	assert.Equal(t, "general", data["type"])
	assert.Equal(t, "active", data["status"])
}

func TestListAgents(t *testing.T) {
	db := setupTestDB()
	router := setupTestRouter(db)

	// Create test agents
	agents := []models.Agent{
		{TenantID: testTenant1ID, Name: "Agent 1", Type: "general", Model: "gpt-4", Status: "active"},
		{TenantID: testTenant1ID, Name: "Agent 2", Type: "biology", Model: "gpt-4", Status: "active"},
		{TenantID: testTenant1ID, Name: "Agent 3", Type: "general", Model: "gpt-4", Status: "archived"},
		{TenantID: testTenant2ID, Name: "Agent 4", Type: "general", Model: "gpt-4", Status: "active"},
	}
	for _, agent := range agents {
		db.Create(&agent)
	}

	req, _ := http.NewRequest("GET", "/api/v1/agents", nil)
	w := httptest.NewRecorder()
	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)

	var response map[string]interface{}
	json.Unmarshal(w.Body.Bytes(), &response)

	data := response["data"].([]interface{})
	// Should return 2 agents (exclude archived and other tenant)
	assert.Equal(t, 2, len(data))
}

func TestGetAgent(t *testing.T) {
	db := setupTestDB()
	router := setupTestRouter(db)

	// Create test agent
	agent := models.Agent{
		TenantID:    testTenant1ID,
		Name:        "Test Agent",
		Type:        "general",
		Model:       "gpt-4",
		Description: "Test description",
		Status:      "active",
	}
	db.Create(&agent)

	req, _ := http.NewRequest("GET", "/api/v1/agents/1", nil)
	w := httptest.NewRecorder()
	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)

	var response map[string]interface{}
	json.Unmarshal(w.Body.Bytes(), &response)

	data := response["data"].(map[string]interface{})
	assert.Equal(t, "Test Agent", data["name"])
	assert.Equal(t, "Test description", data["description"])
}

func TestUpdateAgent(t *testing.T) {
	db := setupTestDB()
	router := setupTestRouter(db)

	// Create test agent
	agent := models.Agent{
		TenantID: testTenant1ID,
		Name:     "Original Name",
		Type:     "general",
		Model:    "gpt-4",
		Status:   "active",
	}
	db.Create(&agent)

	newName := "Updated Name"
	newDesc := "Updated description"
	reqBody := models.UpdateAgentRequest{
		Name:        &newName,
		Description: &newDesc,
	}

	body, _ := json.Marshal(reqBody)
	req, _ := http.NewRequest("PUT", "/api/v1/agents/1", bytes.NewBuffer(body))
	req.Header.Set("Content-Type", "application/json")

	w := httptest.NewRecorder()
	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)

	var response map[string]interface{}
	json.Unmarshal(w.Body.Bytes(), &response)

	data := response["data"].(map[string]interface{})
	assert.Equal(t, "Updated Name", data["name"])
	assert.Equal(t, "Updated description", data["description"])
}

func TestDeleteAgent(t *testing.T) {
	db := setupTestDB()
	router := setupTestRouter(db)

	// Create test agent
	agent := models.Agent{
		TenantID: testTenant1ID,
		Name:     "Test Agent",
		Type:     "general",
		Model:    "gpt-4",
		Status:   "active",
	}
	db.Create(&agent)

	req, _ := http.NewRequest("DELETE", "/api/v1/agents/1", nil)
	w := httptest.NewRecorder()
	router.ServeHTTP(w, req)

	assert.Equal(t, http.StatusOK, w.Code)

	// Verify agent is archived
	var updatedAgent models.Agent
	db.First(&updatedAgent, 1)
	assert.Equal(t, "archived", updatedAgent.Status)
}

func TestTenantIsolation(t *testing.T) {
	db := setupTestDB()
	
	// Create agent for tenant 1
	agent := models.Agent{
		TenantID: testTenant1ID,
		Name:     "Tenant 1 Agent",
		Type:     "general",
		Model:    "gpt-4",
		Status:   "active",
	}
	db.Create(&agent)

	// Try to access with tenant 2
	gin.SetMode(gin.TestMode)
	r := gin.New()
	
	handler := NewAgentsHandler(db)
	
	// Simulate JWT middleware with different tenant_id
	r.Use(func(c *gin.Context) {
		c.Set("tenant_id", uint(2))
		c.Next()
	})
	
	agents := r.Group("/api/v1/agents")
	handler.RegisterRoutes(agents)

	req, _ := http.NewRequest("GET", "/api/v1/agents/1", nil)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	// Should return 404 because agent belongs to different tenant
	assert.Equal(t, http.StatusNotFound, w.Code)
}
