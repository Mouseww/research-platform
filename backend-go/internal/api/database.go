package api

import (
	"fmt"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// DatabaseHandler handles database management API requests
type DatabaseHandler struct {
	db *gorm.DB
}

// NewDatabaseHandler creates a new database handler
func NewDatabaseHandler(db *gorm.DB) *DatabaseHandler {
	return &DatabaseHandler{db: db}
}

// TableInfo 数据库表信息
type TableInfo struct {
	Name      string `json:"name"`
	Rows      int64  `json:"rows"`
	Size      string `json:"size"`
	UpdatedAt string `json:"updated_at,omitempty"`
}

// DatabaseStats 数据库统计信息
type DatabaseStats struct {
	TotalTables int64       `json:"total_tables"`
	TotalSize   string      `json:"total_size"`
	Tables      []TableInfo `json:"tables"`
}

// GetDatabaseTables 获取数据库表信息
// GET /api/v1/database/tables
func (h *DatabaseHandler) GetDatabaseTables(c *gin.Context) {
	if h.db == nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "Database connection not available",
		})
		return
	}

	// 查询所有用户表（排除系统表）
	var tables []struct {
		TableName string
	}

	query := `
		SELECT table_name 
		FROM information_schema.tables 
		WHERE table_schema = 'public' 
		AND table_type = 'BASE TABLE'
		ORDER BY table_name
	`

	if err := h.db.Raw(query).Scan(&tables).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error":   "Failed to fetch tables",
			"details": err.Error(),
		})
		return
	}

	// 获取每个表的详细信息
	var tableInfos []TableInfo

	for _, table := range tables {
		var rowCount int64
		var tableSize string
		var lastModified *time.Time

		// 获取行数
		countQuery := fmt.Sprintf("SELECT COUNT(*) FROM %s", table.TableName)
		h.db.Raw(countQuery).Scan(&rowCount)

		// 获取表大小
		sizeQuery := `
			SELECT pg_size_pretty(pg_total_relation_size($1::text))
		`
		h.db.Raw(sizeQuery, table.TableName).Scan(&tableSize)

		// 获取最后修改时间（如果表有 updated_at 字段）
		checkColumnQuery := `
			SELECT column_name 
			FROM information_schema.columns 
			WHERE table_name = $1 
			AND column_name = 'updated_at'
		`
		var columnName string
		h.db.Raw(checkColumnQuery, table.TableName).Scan(&columnName)

		if columnName != "" {
			lastModQuery := fmt.Sprintf("SELECT MAX(updated_at) FROM %s", table.TableName)
			h.db.Raw(lastModQuery).Scan(&lastModified)
		}

		info := TableInfo{
			Name: table.TableName,
			Rows: rowCount,
			Size: tableSize,
		}

		if lastModified != nil {
			info.UpdatedAt = lastModified.Format(time.RFC3339)
		}

		tableInfos = append(tableInfos, info)
	}

	// 计算总大小
	var totalSize string
	totalSizeQuery := `
		SELECT pg_size_pretty(pg_database_size(current_database()))
	`
	h.db.Raw(totalSizeQuery).Scan(&totalSize)

	stats := DatabaseStats{
		TotalTables: int64(len(tableInfos)),
		TotalSize:   totalSize,
		Tables:      tableInfos,
	}

	c.JSON(http.StatusOK, stats)
}

// GetDatabaseHealth 获取数据库健康状态
// GET /api/v1/database/health
func (h *DatabaseHandler) GetDatabaseHealth(c *gin.Context) {
	if h.db == nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{
			"status":  "unhealthy",
			"error":   "Database connection not available",
			"healthy": false,
		})
		return
	}

	// 测试数据库连接
	sqlDB, err := h.db.DB()
	if err != nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{
			"status":  "unhealthy",
			"error":   fmt.Sprintf("Failed to get DB instance: %v", err),
			"healthy": false,
		})
		return
	}

	if err := sqlDB.Ping(); err != nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{
			"status":  "unhealthy",
			"error":   fmt.Sprintf("Database ping failed: %v", err),
			"healthy": false,
		})
		return
	}

	// 获取连接池统计
	stats := sqlDB.Stats()

	// 获取数据库版本
	var version string
	h.db.Raw("SELECT version()").Scan(&version)

	c.JSON(http.StatusOK, gin.H{
		"status":  "healthy",
		"healthy": true,
		"version": version,
		"connections": gin.H{
			"open":        stats.OpenConnections,
			"in_use":      stats.InUse,
			"idle":        stats.Idle,
			"max_open":    stats.MaxOpenConnections,
			"wait_count":  stats.WaitCount,
			"wait_duration": stats.WaitDuration.String(),
		},
		"timestamp": time.Now().Format(time.RFC3339),
	})
}

// VacuumDatabase 清理数据库
// POST /api/v1/database/vacuum
func (h *DatabaseHandler) VacuumDatabase(c *gin.Context) {
	if h.db == nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "Database connection not available",
		})
		return
	}

	// 执行 VACUUM ANALYZE
	if err := h.db.Exec("VACUUM ANALYZE").Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error":   "Failed to vacuum database",
			"details": err.Error(),
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"message":   "Database vacuum completed successfully",
		"timestamp": time.Now().Format(time.RFC3339),
	})
}
