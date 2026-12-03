package model

import (
	"time"

	"gorm.io/gorm"
)

// UserAPIKey 是用户或外部脚本调用本站工作台接口时使用的个人凭证。
// 数据库仅保存 SHA-256 哈希，明文只在创建时返回一次，列表展示仅保留前缀与末四位。
type UserAPIKey struct {
	ID         string         `json:"id" gorm:"primaryKey;size:36"`
	UserID     string         `json:"userId" gorm:"size:36;not null;index"`
	Name       string         `json:"name" gorm:"size:40;not null"`
	KeyPrefix  string         `json:"keyPrefix" gorm:"size:16;not null"`
	KeyLast4   string         `json:"keyLast4" gorm:"size:8;not null"`
	KeyHash    string         `json:"-" gorm:"size:64;not null;uniqueIndex"`
	ExpiresAt  *time.Time     `json:"expiresAt,omitempty"`
	LastUsedAt *time.Time     `json:"lastUsedAt,omitempty"`
	CreatedAt  time.Time      `json:"createdAt"`
	UpdatedAt  time.Time      `json:"updatedAt"`
	DeletedAt  gorm.DeletedAt `json:"-" gorm:"index"`
}
