package models
import (
	"database/sql/driver"
	"encoding/json"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

// JSONB is a custom type for JSONB columns that can hold arrays or objects
type JSONB []byte

// Scan implements the sql.Scanner interface for JSONB
func (j *JSONB) Scan(value interface{}) error {
	if value == nil {
		*j = []byte("{}")
		return nil
	}
	bytes, ok := value.([]byte)
	if !ok {
		return nil
	}
	*j = bytes
	return nil
}

// Value implements the driver.Valuer interface for JSONB
func (j JSONB) Value() (driver.Value, error) {
	if len(j) == 0 {
		return []byte("{}"), nil
	}
	return []byte(j), nil
}

// MarshalJSON implements json.Marshaler
func (j JSONB) MarshalJSON() ([]byte, error) {
	if len(j) == 0 {
		return []byte("{}"), nil
	}
	return j, nil
}

// UnmarshalJSON implements json.Unmarshaler
func (j *JSONB) UnmarshalJSON(data []byte) error {
	if len(data) == 0 {
		*j = []byte("{}")
		return nil
	}
	*j = data
	return nil
}

// Agent represents an AI agent configuration
type Agent struct {
	ID           uuid.UUID      `gorm:"type:uuid;primarykey;default:gen_random_uuid()" json:"id"`
	TenantID     uuid.UUID      `gorm:"type:uuid;index;not null" json:"tenant_id"`
	Name         string         `gorm:"not null" json:"name"`
	Type         string         `gorm:"not null" json:"type"`
	Description  string         `json:"description"`
	Icon         string         `json:"icon"`
	Model        string         `gorm:"not null" json:"model"`
	Temperature  float64        `gorm:"default:0.7" json:"temperature"`
	MaxTokens    int            `gorm:"default:2000" json:"max_tokens"`
	SystemPrompt string         `gorm:"type:text" json:"system_prompt"`
	Tools        JSONB          `gorm:"type:jsonb" json:"tools"`
	Skills       JSONB          `gorm:"type:jsonb" json:"skills"`
	ProviderID   *uuid.UUID     `gorm:"type:uuid;index" json:"provider_id,omitempty"`
	Provider     *Provider      `gorm:"foreignKey:ProviderID" json:"provider,omitempty"`
	Status       string         `gorm:"default:'active';index" json:"status"`
	CreatedAt    time.Time      `json:"created_at"`
	UpdatedAt    time.Time      `json:"updated_at"`
	DeletedAt    gorm.DeletedAt `gorm:"index" json:"deleted_at,omitempty"`
}

// TableName specifies the table name for Agent model
func (Agent) TableName() string {
	return "agents"
}

// CreateAgentRequest represents the request body for creating an agent
type CreateAgentRequest struct {
	Name         string                 `json:"name" binding:"required"`
	Type         string                 `json:"type" binding:"required"`
	Description  string                 `json:"description"`
	Icon         string                 `json:"icon"`
	Model        string                 `json:"model" binding:"required"`
	Temperature  float64                `json:"temperature"`
	MaxTokens    int                    `json:"max_tokens"`
	SystemPrompt string                 `json:"system_prompt"`
	Tools        map[string]interface{} `json:"tools"`
	// Skills accepts []string or {name:true} map — stored as JSON array of names
	Skills json.RawMessage `json:"skills"`
}

// UpdateAgentRequest represents the request body for updating an agent
type UpdateAgentRequest struct {
	Name         *string                 `json:"name"`
	Type         *string                 `json:"type"`
	Description  *string                 `json:"description"`
	Icon         *string                 `json:"icon"`
	Model        *string                 `json:"model"`
	Temperature  *float64                `json:"temperature"`
	MaxTokens    *int                    `json:"max_tokens"`
	SystemPrompt *string                 `json:"system_prompt"`
	Tools        *map[string]interface{} `json:"tools"`
	// Skills accepts []string or {name:true} map — stored as JSON array of names
	Skills *json.RawMessage `json:"skills"`
	Status *string          `json:"status"`
}
