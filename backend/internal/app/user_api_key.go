package app

import (
	"errors"
	"fmt"
	"strings"
	"time"
	"unicode/utf8"

	"gorm.io/gorm"

	"yingce/backend/internal/auth"
	"yingce/backend/internal/model"
	"yingce/backend/internal/repository"
)

const (
	// UserAPIKeyPrefix 用于快速识别本站签发的个人 API Key，避免与上游渠道的 sk- 等 Bearer Key 混淆。
	UserAPIKeyPrefix = "yck_"
	// MaxUserAPIKeys 是每个账号同时有效的 API Key 上限。
	MaxUserAPIKeys = 10
	// UserAPIKeyNameMaxRunes 是 Key 名称允许的最大字符数。
	UserAPIKeyNameMaxRunes = 40
	// MaxUserAPIKeyExpireDays 允许设置的最长有效期（天），0 表示永不过期。
	MaxUserAPIKeyExpireDays = 3650
	// userAPIKeyTouchInterval 是最后使用时间的最小写库间隔。
	userAPIKeyTouchInterval = time.Minute
)

type CreateUserAPIKeyRequest struct {
	Name          string `json:"name"`
	ExpiresInDays int    `json:"expiresInDays,omitempty"`
}

// CreatedUserAPIKey 是新建 API Key 的响应体；Secret 明文仅在创建时返回一次。
type CreatedUserAPIKey struct {
	Key    model.UserAPIKey `json:"key"`
	Secret string           `json:"secret"`
}

func (s *Service) CreateUserAPIKey(actor *model.User, req CreateUserAPIKeyRequest) (*CreatedUserAPIKey, error) {
	if actor == nil {
		return nil, Unauthorized("请先登录")
	}
	name := strings.TrimSpace(req.Name)
	if name == "" {
		return nil, BadAuthRequest("请填写 API Key 名称")
	}
	if utf8.RuneCountInString(name) > UserAPIKeyNameMaxRunes {
		return nil, BadAuthRequest(fmt.Sprintf("API Key 名称不能超过 %d 个字符", UserAPIKeyNameMaxRunes))
	}
	if req.ExpiresInDays < 0 || req.ExpiresInDays > MaxUserAPIKeyExpireDays {
		return nil, BadAuthRequest(fmt.Sprintf("有效期必须在 0 到 %d 天之间（0 表示永不过期）", MaxUserAPIKeyExpireDays))
	}
	now := time.Now().UTC()
	var expiresAt *time.Time
	if req.ExpiresInDays > 0 {
		t := now.Add(time.Duration(req.ExpiresInDays) * 24 * time.Hour)
		expiresAt = &t
	}
	secret := UserAPIKeyPrefix + auth.RandomToken()
	key := model.UserAPIKey{
		ID:        newID(),
		UserID:    actor.ID,
		Name:      name,
		KeyPrefix: secret[:len(UserAPIKeyPrefix)+4],
		KeyLast4:  secret[len(secret)-4:],
		KeyHash:   auth.HashToken(secret),
		ExpiresAt: expiresAt,
		CreatedAt: now,
		UpdatedAt: now,
	}
	if err := s.repo.CreateUserAPIKey(&key, MaxUserAPIKeys); err != nil {
		if errors.Is(err, repository.ErrUserAPIKeyLimit) {
			return nil, BadAuthRequest(fmt.Sprintf("最多只能同时拥有 %d 个 API Key，请先删除不用的 Key", MaxUserAPIKeys))
		}
		return nil, fmt.Errorf("保存 API Key 失败：%w", err)
	}
	return &CreatedUserAPIKey{Key: key, Secret: secret}, nil
}

func (s *Service) UserAPIKeys(actor *model.User) ([]model.UserAPIKey, error) {
	if actor == nil {
		return nil, Unauthorized("请先登录")
	}
	keys, err := s.repo.UserAPIKeys(actor.ID)
	if err != nil {
		return nil, err
	}
	if keys == nil {
		keys = []model.UserAPIKey{}
	}
	return keys, nil
}

func (s *Service) DeleteUserAPIKey(actor *model.User, id string) error {
	if actor == nil {
		return Unauthorized("请先登录")
	}
	id = strings.TrimSpace(id)
	if id == "" {
		return BadAuthRequest("缺少 API Key ID")
	}
	deleted, err := s.repo.DeleteUserAPIKey(actor.ID, id)
	if err != nil {
		return err
	}
	if !deleted {
		return NotFound("API Key 不存在或已删除")
	}
	return nil
}

// AuthenticateUserAPIKey 校验个人 API Key 并返回对应活跃用户。
// 不存在、已删除或已过期的 Key 统一返回 401；账号被禁用时返回 403，与网页会话一致。
func (s *Service) AuthenticateUserAPIKey(secret string) (*model.User, error) {
	secret = strings.TrimSpace(secret)
	if !strings.HasPrefix(secret, UserAPIKeyPrefix) || len(secret) <= len(UserAPIKeyPrefix) {
		return nil, Unauthorized("API Key 无效")
	}
	key, err := s.repo.UserAPIKeyByHash(auth.HashToken(secret))
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, Unauthorized("API Key 无效")
	}
	if err != nil {
		return nil, err
	}
	now := time.Now().UTC()
	if key.ExpiresAt != nil && now.After(*key.ExpiresAt) {
		return nil, Unauthorized("API Key 已过期，请重新生成")
	}
	user, err := s.repo.User(key.UserID)
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, Unauthorized("API Key 无效")
	}
	if err != nil {
		return nil, err
	}
	if user.Status != model.UserStatusActive {
		return nil, Forbidden("该账号已被禁用")
	}
	if key.LastUsedAt == nil || now.Sub(*key.LastUsedAt) >= userAPIKeyTouchInterval {
		_ = s.repo.TouchUserAPIKey(key.ID, now, userAPIKeyTouchInterval)
	}
	return user, nil
}
