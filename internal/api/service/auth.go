package service

import (
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"net/mail"
	"strings"
	"time"
	"unicode"

	"github.com/asim9115/incidentix/internal/api/repository"
	"github.com/asim9115/incidentix/internal/api/webhook"
	"golang.org/x/crypto/bcrypt"
)

const sessionTTL = 30 * 24 * time.Hour

var (
	ErrInvalidCredentials = errors.New("invalid email or password")
	ErrValidation         = errors.New("validation failed")
)

type userStore interface {
	CreateUser(ctx context.Context, user *repository.User) error
	GetUserByEmail(ctx context.Context, email string) (*repository.User, error)
	GetUserByID(ctx context.Context, id string) (*repository.User, error)
	UpdateUserProfile(ctx context.Context, id, name, discordUserID, discordWebhookURL string) (*repository.User, error)
	SetUserRole(ctx context.Context, id, role string) error
	CreateSession(ctx context.Context, id, userID, tokenHash string, expiresAt time.Time) error
	DeleteSessionByToken(ctx context.Context, rawToken string) error
	DeleteExpiredSessions(ctx context.Context) (int64, error)
}

type AuthResult struct {
	Token string           `json:"token"`
	User  *repository.User `json:"user"`
}

type AuthService struct {
	repo       userStore
	notifier   *webhook.Webhook
	adminEmail string
}

func NewAuthService(repo userStore, notifier *webhook.Webhook, adminEmail ...string) *AuthService {
	admin := ""
	if len(adminEmail) > 0 {
		admin = strings.ToLower(strings.TrimSpace(adminEmail[0]))
	}
	return &AuthService{
		repo:       repo,
		notifier:   notifier,
		adminEmail: admin,
	}
}

func (s *AuthService) Signup(ctx context.Context, email, password, name string) (*AuthResult, error) {
	role := "user"
	normalized := strings.TrimSpace(strings.ToLower(email))
	if s.adminEmail != "" && normalized == s.adminEmail {
		role = "admin"
	}

	user, err := s.createUserRecord(ctx, email, password, name, role)
	if err != nil {
		return nil, err
	}

	token, err := s.issueSession(ctx, user.ID)
	if err != nil {
		return nil, err
	}
	return &AuthResult{Token: token, User: user}, nil
}

func (s *AuthService) CreateUserByAdmin(ctx context.Context, email, password, name, role string) (*repository.User, error) {
	cleanRole := strings.ToLower(strings.TrimSpace(role))
	if cleanRole == "" {
		cleanRole = "user"
	}
	if cleanRole != "user" && cleanRole != "admin" {
		return nil, fmt.Errorf("%w: role must be user or admin", ErrValidation)
	}
	return s.createUserRecord(ctx, email, password, name, cleanRole)
}

func (s *AuthService) createUserRecord(ctx context.Context, email, password, name, role string) (*repository.User, error) {
	normalizedEmail, err := normalizeEmail(email)
	if err != nil {
		return nil, fmt.Errorf("%w: %v", ErrValidation, err)
	}
	if err := validatePassword(password); err != nil {
		return nil, fmt.Errorf("%w: %v", ErrValidation, err)
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return nil, err
	}

	cleanName := strings.TrimSpace(name)
	if cleanName == "" {
		cleanName, _, _ = strings.Cut(normalizedEmail, "@")
	}

	user := &repository.User{
		ID:           "usr_" + rand.Text()[:12],
		Email:        normalizedEmail,
		PasswordHash: string(hash),
		Name:         cleanName,
		Role:         role,
		CreatedAt:    time.Now().UTC(),
	}
	if err := s.repo.CreateUser(ctx, user); err != nil {
		return nil, err
	}
	return user, nil
}

func (s *AuthService) Login(ctx context.Context, email, password string) (*AuthResult, error) {
	normalizedEmail, err := normalizeEmail(email)
	if err != nil || password == "" {
		return nil, ErrInvalidCredentials
	}

	user, err := s.repo.GetUserByEmail(ctx, normalizedEmail)
	if err != nil {
		return nil, err
	}
	if user == nil {
		return nil, ErrInvalidCredentials
	}

	if err := bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(password)); err != nil {
		return nil, ErrInvalidCredentials
	}

	if s.adminEmail != "" && normalizedEmail == s.adminEmail && user.Role != "admin" {
		if err := s.repo.SetUserRole(ctx, user.ID, "admin"); err == nil {
			user.Role = "admin"
		}
	}

	token, err := s.issueSession(ctx, user.ID)
	if err != nil {
		return nil, err
	}
	return &AuthResult{Token: token, User: user}, nil
}

func (s *AuthService) Logout(ctx context.Context, rawToken string) error {
	return s.repo.DeleteSessionByToken(ctx, rawToken)
}

func (s *AuthService) GetProfile(ctx context.Context, userID string) (*repository.User, error) {
	return s.repo.GetUserByID(ctx, userID)
}

func (s *AuthService) UpdateProfile(ctx context.Context, userID, name, discordUserID, discordWebhookURL string) (*repository.User, error) {
	cleanWebhook, err := webhook.ValidateDiscordWebhookURL(discordWebhookURL)
	if err != nil {
		return nil, fmt.Errorf("%w: %v", ErrValidation, err)
	}
	cleanDiscordID := strings.TrimSpace(discordUserID)
	if cleanDiscordID != "" && !isDigits(cleanDiscordID) {
		return nil, fmt.Errorf("%w: discord_user_id must contain only digits", ErrValidation)
	}
	cleanName := strings.TrimSpace(name)
	return s.repo.UpdateUserProfile(ctx, userID, cleanName, cleanDiscordID, cleanWebhook)
}

func (s *AuthService) SendTestWebhook(ctx context.Context, userID string) error {
	user, err := s.repo.GetUserByID(ctx, userID)
	if err != nil {
		return err
	}
	if user == nil {
		return fmt.Errorf("%w: user not found", ErrValidation)
	}
	if user.DiscordWebhookURL == "" {
		return fmt.Errorf("%w: configure a Discord webhook URL first", ErrValidation)
	}
	if s.notifier == nil {
		return fmt.Errorf("webhook client unavailable")
	}

	msg := fmt.Sprintf("✅ **Incidentix Test Alert**\nAccount: %s\nTime: %s",
		user.Email, time.Now().UTC().Format("2006-01-02 15:04:05 UTC"))
	return s.notifier.SendAlertTo(ctx, user.DiscordWebhookURL, user.DiscordUserID, msg)
}

func (s *AuthService) DeleteExpiredSessions(ctx context.Context) (int64, error) {
	return s.repo.DeleteExpiredSessions(ctx)
}

func (s *AuthService) issueSession(ctx context.Context, userID string) (string, error) {
	rawToken := "ixs-" + rand.Text()
	expiresAt := time.Now().UTC().Add(sessionTTL)
	if err := s.repo.CreateSession(ctx, rand.Text()[:16], userID, repository.HashToken(rawToken), expiresAt); err != nil {
		return "", err
	}
	return rawToken, nil
}

func normalizeEmail(raw string) (string, error) {
	trimmed := strings.TrimSpace(strings.ToLower(raw))
	if trimmed == "" || len(trimmed) > 254 {
		return "", fmt.Errorf("valid email is required")
	}
	addr, err := mail.ParseAddress(trimmed)
	if err != nil || addr.Address != trimmed || !strings.Contains(trimmed, ".") {
		return "", fmt.Errorf("valid email is required")
	}
	return trimmed, nil
}

func validatePassword(password string) error {
	if len(password) < 8 {
		return fmt.Errorf("password must be at least 8 characters")
	}
	if len([]byte(password)) > 72 {
		return fmt.Errorf("password must be 72 bytes or fewer")
	}
	return nil
}

func isDigits(s string) bool {
	if len(s) > 32 {
		return false
	}
	for _, r := range s {
		if !unicode.IsDigit(r) {
			return false
		}
	}
	return true
}
