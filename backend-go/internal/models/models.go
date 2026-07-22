package models

import (
	"database/sql/driver"
	"encoding/json"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

// StringArray - JSONB string array type for PostgreSQL
type StringArray []string

func (a StringArray) Value() (driver.Value, error) {
	if len(a) == 0 {
		return "[]", nil
	}
	return json.Marshal(a)
}

func (a *StringArray) Scan(value interface{}) error {
	if value == nil {
		*a = []string{}
		return nil
	}
	bytes, ok := value.([]byte)
	if !ok {
		return nil
	}
	return json.Unmarshal(bytes, a)
}

// 用户角色
type UserRole string

const (
	RoleAdmin     UserRole = "admin"
	RolePI        UserRole = "pi"        // Principal Investigator
	RoleResearcher UserRole = "researcher"
	RoleGuest     UserRole = "guest"
)

// 租户（多租户支持）
type Tenant struct {
	ID          uuid.UUID      `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	Name        string         `gorm:"not null;uniqueIndex" json:"name"`
	DisplayName string         `gorm:"not null" json:"display_name"`
	Status      string         `gorm:"default:'active'" json:"status"`
	Metadata    string         `gorm:"type:jsonb" json:"metadata,omitempty"`
	CreatedAt   time.Time      `json:"created_at"`
	UpdatedAt   time.Time      `json:"updated_at"`
	DeletedAt   gorm.DeletedAt `gorm:"index" json:"-"`
}

// 用户
type User struct {
	ID           uuid.UUID      `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	TenantID     uuid.UUID      `gorm:"type:uuid;not null;index" json:"tenant_id"`
	Email        string         `gorm:"not null;uniqueIndex" json:"email"`
	PasswordHash string         `gorm:"column:password_hash" json:"-"`
	FullName     string         `gorm:"column:full_name" json:"full_name"`
	Role         UserRole       `gorm:"column:role;type:varchar(50);not null;default:'researcher'" json:"role"`
	Status       string         `gorm:"default:'active'" json:"status"`
	Avatar       string         `json:"avatar,omitempty"`
	Metadata     string         `gorm:"type:jsonb" json:"metadata,omitempty"`
	LastLoginAt  *time.Time     `json:"last_login_at,omitempty"`
	CreatedAt    time.Time      `json:"created_at"`
	UpdatedAt    time.Time      `json:"updated_at"`
	DeletedAt    gorm.DeletedAt `gorm:"index" json:"-"`
	
	Tenant       Tenant         `gorm:"foreignKey:TenantID" json:"tenant,omitempty"`
}

// 项目可见性
type ProjectVisibility string

const (
	VisibilityPrivate  ProjectVisibility = "private"
	VisibilityInternal ProjectVisibility = "internal"
	VisibilityPublic   ProjectVisibility = "public"
)

// 项目
type Project struct {
	ID          uuid.UUID         `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	TenantID    uuid.UUID         `gorm:"type:uuid;not null;index" json:"tenant_id"`
	Name        string            `gorm:"not null" json:"name"`
	Description string            `json:"description,omitempty"`
	OwnerID     uuid.UUID         `gorm:"type:uuid;not null;index" json:"owner_id"`
	Visibility  ProjectVisibility `gorm:"type:varchar(50);not null;default:'private'" json:"visibility"`
	Status      string            `gorm:"default:'active'" json:"status"`
	StoragePath string            `gorm:"not null" json:"storage_path"` // SeaweedFS 路径
	Tags        string            `gorm:"type:jsonb" json:"tags,omitempty"`
	Metadata    string            `gorm:"type:jsonb" json:"metadata,omitempty"`
	CreatedAt   time.Time         `json:"created_at"`
	UpdatedAt   time.Time         `json:"updated_at"`
	DeletedAt   gorm.DeletedAt    `gorm:"index" json:"-"`
	
	Tenant      Tenant            `gorm:"foreignKey:TenantID" json:"tenant,omitempty"`
	Owner       User              `gorm:"foreignKey:OwnerID" json:"owner,omitempty"`
}

// 项目成员
type ProjectMember struct {
	ID        uuid.UUID      `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	ProjectID uuid.UUID      `gorm:"type:uuid;not null;index" json:"project_id"`
	UserID    uuid.UUID      `gorm:"type:uuid;not null;index" json:"user_id"`
	Role      string         `gorm:"not null" json:"role"` // owner, member, viewer
	CreatedAt time.Time      `json:"created_at"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`
	
	Project   Project        `gorm:"foreignKey:ProjectID" json:"project,omitempty"`
	User      User           `gorm:"foreignKey:UserID" json:"user,omitempty"`
}

// 文件
type File struct {
	ID          uuid.UUID      `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	ProjectID   uuid.UUID      `gorm:"type:uuid;not null;index" json:"project_id"`
	UploaderID  uuid.UUID      `gorm:"type:uuid;not null;index" json:"uploader_id"`
	Name        string         `gorm:"not null" json:"name"`
	Path        string         `gorm:"not null" json:"path"` // SeaweedFS 路径
	Size        int64          `gorm:"not null" json:"size"`
	MimeType    string         `json:"mime_type,omitempty"`
	Hash        string         `gorm:"index" json:"hash,omitempty"`
	Status      string         `gorm:"default:'active'" json:"status"`
	Metadata    string         `gorm:"type:jsonb" json:"metadata,omitempty"`
	CreatedAt   time.Time      `json:"created_at"`
	UpdatedAt   time.Time      `json:"updated_at"`
	DeletedAt   gorm.DeletedAt `gorm:"index" json:"-"`
	
	Project     Project        `gorm:"foreignKey:ProjectID" json:"project,omitempty"`
	Uploader    User           `gorm:"foreignKey:UploaderID" json:"uploader,omitempty"`
}

// Agent 会话
type AgentSession struct {
	ID          uuid.UUID      `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	ProjectID   uuid.UUID      `gorm:"type:uuid;not null;index" json:"project_id"`
	UserID      uuid.UUID      `gorm:"type:uuid;not null;index" json:"user_id"`
	AgentType   string         `gorm:"not null" json:"agent_type"` // openscience, data-analysis, etc.
	Status      string         `gorm:"default:'active'" json:"status"`
	Config      string         `gorm:"type:jsonb" json:"config,omitempty"`
	State       string         `gorm:"type:jsonb" json:"state,omitempty"`
	StartedAt   time.Time      `json:"started_at"`
	EndedAt     *time.Time     `json:"ended_at,omitempty"`
	CreatedAt   time.Time      `json:"created_at"`
	UpdatedAt   time.Time      `json:"updated_at"`
	DeletedAt   gorm.DeletedAt `gorm:"index" json:"-"`
	
	Project     Project        `gorm:"foreignKey:ProjectID" json:"project,omitempty"`
	User        User           `gorm:"foreignKey:UserID" json:"user,omitempty"`
}

// 实验记录
type Experiment struct {
	ID          uuid.UUID      `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	ProjectID   uuid.UUID      `gorm:"type:uuid;not null;index" json:"project_id"`
	CreatorID   uuid.UUID      `gorm:"type:uuid;not null;index" json:"creator_id"`
	Name        string         `gorm:"not null" json:"name"`
	Description string         `json:"description,omitempty"`
	Status      string         `gorm:"default:'draft'" json:"status"` // draft, running, completed, failed
	Parameters  string         `gorm:"type:jsonb" json:"parameters,omitempty"`
	Results     string         `gorm:"type:jsonb" json:"results,omitempty"`
	Metadata    string         `gorm:"type:jsonb" json:"metadata,omitempty"`
	StartedAt   *time.Time     `json:"started_at,omitempty"`
	CompletedAt *time.Time     `json:"completed_at,omitempty"`
	CreatedAt   time.Time      `json:"created_at"`
	UpdatedAt   time.Time      `json:"updated_at"`
	DeletedAt   gorm.DeletedAt `gorm:"index" json:"-"`
	
	Project     Project        `gorm:"foreignKey:ProjectID" json:"project,omitempty"`
	Creator     User           `gorm:"foreignKey:CreatorID" json:"creator,omitempty"`
}

// 审计日志
type AuditLog struct {
	ID         uuid.UUID `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	TenantID   uuid.UUID `gorm:"type:uuid;not null;index" json:"tenant_id"`
	UserID     uuid.UUID `gorm:"type:uuid;index" json:"user_id,omitempty"`
	Action     string    `gorm:"not null;index" json:"action"`
	ResourceType string  `gorm:"index" json:"resource_type,omitempty"`
	ResourceID   uuid.UUID `gorm:"type:uuid;index" json:"resource_id,omitempty"`
	IPAddress  string    `json:"ip_address,omitempty"`
	UserAgent  string    `json:"user_agent,omitempty"`
	Details    string    `gorm:"type:jsonb" json:"details,omitempty"`
	CreatedAt  time.Time `json:"created_at"`
}

// Provider 类型
type ProviderType string

const (
	ProviderTypeOpenAI     ProviderType = "openai"
	ProviderTypeAnthropic  ProviderType = "anthropic"
	ProviderTypeAzure      ProviderType = "azure"
	ProviderTypeOllama     ProviderType = "ollama"
	ProviderTypeCustom     ProviderType = "custom"
)

// LLM Provider 配置
type Provider struct {
	ID        uuid.UUID      `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	TenantID  uuid.UUID      `gorm:"type:uuid;not null;index" json:"tenant_id"`
	Name      string         `gorm:"not null" json:"name"`
	Type      ProviderType   `gorm:"type:varchar(50);not null" json:"type"`
	APIKey           string         `gorm:"not null" json:"api_key,omitempty"` // 生产环境应加密
	BaseURL          string         `json:"base_url,omitempty"`
	AvailableModels  StringArray    `gorm:"type:jsonb" json:"available_models,omitempty"` // 可用模型列表
	Enabled          bool           `gorm:"default:true" json:"enabled"`
	CreatedAt time.Time      `json:"created_at"`
	UpdatedAt time.Time      `json:"updated_at"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`

	Tenant    Tenant         `gorm:"foreignKey:TenantID" json:"tenant,omitempty"`
}

// RefreshToken 刷新令牌模型（用于 JWT token 刷新机制）
type RefreshToken struct {
	ID        uuid.UUID      `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	UserID    uuid.UUID      `gorm:"type:uuid;not null;index" json:"user_id"`
	Token     string         `gorm:"type:varchar(500);not null;uniqueIndex" json:"token"`
	ExpiresAt time.Time      `gorm:"not null" json:"expires_at"`
	CreatedAt time.Time      `json:"created_at"`
	UpdatedAt time.Time      `json:"updated_at"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`

	// 关联
	User User `gorm:"foreignKey:UserID;constraint:OnDelete:CASCADE" json:"-"`
}

// KnowledgeFile 知识库文件模型（用户上传的知识库文档）
type KnowledgeFile struct {
	ID        uuid.UUID      `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	UserID    uuid.UUID      `gorm:"type:uuid;not null;index" json:"user_id"`
	FileID    uuid.UUID      `gorm:"type:uuid;not null" json:"file_id"` // 引用 File 表
	FileName  string         `gorm:"type:varchar(255);not null" json:"file_name"`
	FilePath  string         `gorm:"type:text;not null" json:"file_path"`
	FileSize  int64          `gorm:"not null" json:"file_size"`
	Status    string         `gorm:"type:varchar(50);default:'uploaded'" json:"status"` // uploaded, processing, indexed, failed
	CreatedAt time.Time      `json:"created_at"`
	UpdatedAt time.Time      `json:"updated_at"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`

	// 关联
	User User `gorm:"foreignKey:UserID;constraint:OnDelete:CASCADE" json:"-"`
	File File `gorm:"foreignKey:FileID;constraint:OnDelete:CASCADE" json:"file,omitempty"`
}
