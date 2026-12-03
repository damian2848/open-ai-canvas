package repository

import (
	"errors"
	"time"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"yingce/backend/internal/model"
)

// ErrUserAPIKeyLimit 表示当前账号的有效 API Key 数量已达上限。
var ErrUserAPIKeyLimit = errors.New("user api key limit reached")

// CreateUserAPIKey 在同一事务内检查数量上限并落库。
// PostgreSQL 先对用户行加排他锁，防止同一用户并发创建越过上限。
func (r *Repository) CreateUserAPIKey(key *model.UserAPIKey, limit int64) error {
	return r.db.Transaction(func(tx *gorm.DB) error {
		query := tx.Select("id").Where("id = ?", key.UserID)
		if r.Dialect() == "postgres" {
			query = query.Clauses(clause.Locking{Strength: "UPDATE"})
		}
		var owner model.User
		if err := query.First(&owner).Error; err != nil {
			return err
		}
		var count int64
		if err := tx.Model(&model.UserAPIKey{}).Where("user_id = ?", key.UserID).Count(&count).Error; err != nil {
			return err
		}
		if count >= limit {
			return ErrUserAPIKeyLimit
		}
		return tx.Create(key).Error
	})
}

func (r *Repository) UserAPIKeys(userID string) ([]model.UserAPIKey, error) {
	var keys []model.UserAPIKey
	err := r.db.Where("user_id = ?", userID).Order("created_at DESC").Find(&keys).Error
	return keys, err
}

func (r *Repository) UserAPIKeyByHash(hash string) (*model.UserAPIKey, error) {
	var key model.UserAPIKey
	if err := r.db.Where("key_hash = ?", hash).First(&key).Error; err != nil {
		return nil, err
	}
	return &key, nil
}

// DeleteUserAPIKey 软删除属于当前用户的 Key；返回值用于区分已删除与不存在。
func (r *Repository) DeleteUserAPIKey(userID string, id string) (bool, error) {
	result := r.db.Where("id = ? AND user_id = ?", id, userID).Delete(&model.UserAPIKey{})
	return result.RowsAffected > 0, result.Error
}

// TouchUserAPIKey 按最小间隔节流更新最后使用时间，避免高频请求反复写库。
func (r *Repository) TouchUserAPIKey(id string, at time.Time, interval time.Duration) error {
	return r.db.Model(&model.UserAPIKey{}).
		Where("id = ? AND (last_used_at IS NULL OR last_used_at < ?)", id, at.Add(-interval)).
		UpdateColumn("last_used_at", at).Error
}
