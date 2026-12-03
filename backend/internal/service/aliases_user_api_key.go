package service

import "yingce/backend/internal/app"

const (
	UserAPIKeyPrefix        = app.UserAPIKeyPrefix
	MaxUserAPIKeys          = app.MaxUserAPIKeys
	UserAPIKeyNameMaxRunes  = app.UserAPIKeyNameMaxRunes
	MaxUserAPIKeyExpireDays = app.MaxUserAPIKeyExpireDays
)

type (
	CreateUserAPIKeyRequest = app.CreateUserAPIKeyRequest
	CreatedUserAPIKey       = app.CreatedUserAPIKey
)
