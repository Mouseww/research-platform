package models

import (
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

// Conversation 对话
type Conversation struct {
	ID        uuid.UUID      `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	UserID    uuid.UUID      `gorm:"type:uuid;not null;index" json:"user_id"`
	AgentID   *uuid.UUID     `gorm:"type:uuid;index" json:"agent_id,omitempty"`
	Title     string         `gorm:"type:varchar(500);not null" json:"title"`
	Status    string         `gorm:"type:varchar(50);default:'active'" json:"status"`
	Metadata  string         `gorm:"type:jsonb" json:"metadata,omitempty"`
	CreatedAt time.Time      `json:"created_at"`
	UpdatedAt time.Time      `json:"updated_at"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`

	User         User      `gorm:"foreignKey:UserID" json:"user,omitempty"`
	Agent        *Agent    `gorm:"foreignKey:AgentID" json:"agent,omitempty"`
	Messages     []Message `gorm:"foreignKey:ConversationID" json:"messages,omitempty"`
	LastMessage  *Message  `gorm:"-" json:"last_message,omitempty"` // 用于列表展示
	MessageCount int64     `gorm:"-" json:"message_count,omitempty"`
}

// TableName 指定表名
func (Conversation) TableName() string {
	return "conversations"
}
