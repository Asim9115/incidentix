package service

import (
	"context"
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/asim9115/incidentix/internal/api/repository"
)

type memUserStore struct {
	usersByEmail map[string]*repository.User
	usersByID    map[string]*repository.User
	sessions     map[string]string // tokenHash -> userID
}

func newMemUserStore() *memUserStore {
	return &memUserStore{
		usersByEmail: make(map[string]*repository.User),
		usersByID:    make(map[string]*repository.User),
		sessions:     make(map[string]string),
	}
}

func (m *memUserStore) CreateUser(_ context.Context, user *repository.User) error {
	if _, exists := m.usersByEmail[user.Email]; exists {
		return repository.ErrDuplicateEmail
	}
	cp := *user
	m.usersByEmail[user.Email] = &cp
	m.usersByID[user.ID] = &cp
	return nil
}

func (m *memUserStore) GetUserByEmail(_ context.Context, email string) (*repository.User, error) {
	u, ok := m.usersByEmail[email]
	if !ok {
		return nil, nil
	}
	cp := *u
	return &cp, nil
}

func (m *memUserStore) GetUserByID(_ context.Context, id string) (*repository.User, error) {
	u, ok := m.usersByID[id]
	if !ok {
		return nil, nil
	}
	cp := *u
	return &cp, nil
}

func (m *memUserStore) UpdateUserProfile(_ context.Context, id, name, discordUserID, discordWebhookURL string) (*repository.User, error) {
	u, ok := m.usersByID[id]
	if !ok {
		return nil, nil
	}
	u.Name = name
	u.DiscordUserID = discordUserID
	u.DiscordWebhookURL = discordWebhookURL
	cp := *u
	return &cp, nil
}

func (m *memUserStore) SetUserRole(_ context.Context, id, role string) error {
	if u, ok := m.usersByID[id]; ok {
		u.Role = role
	}
	return nil
}

func (m *memUserStore) CreateSession(_ context.Context, _, userID, tokenHash string, _ time.Time) error {
	m.sessions[tokenHash] = userID
	return nil
}

func (m *memUserStore) DeleteSessionByToken(_ context.Context, rawToken string) error {
	delete(m.sessions, repository.HashToken(rawToken))
	return nil
}

func (m *memUserStore) DeleteExpiredSessions(_ context.Context) (int64, error) {
	return 0, nil
}

func TestAuthSignupLoginAndProfile(t *testing.T) {
	store := newMemUserStore()
	auth := NewAuthService(store, nil, "admin@example.com")
	ctx := context.Background()

	res, err := auth.Signup(ctx, "Alice@Example.com", "strongpass123", "Alice")
	if err != nil {
		t.Fatalf("Signup: %v", err)
	}
	if res.User.Email != "alice@example.com" || res.User.Role != "user" || !strings.HasPrefix(res.Token, "ixs-") {
		t.Fatalf("unexpected signup result: %+v", res)
	}

	adminRes, err := auth.Signup(ctx, "Admin@Example.com", "strongpass123", "Admin")
	if err != nil {
		t.Fatalf("Admin Signup: %v", err)
	}
	if adminRes.User.Role != "admin" {
		t.Fatalf("admin role = %q, want admin", adminRes.User.Role)
	}

	// Duplicate signup rejected.
	if _, err := auth.Signup(ctx, "alice@example.com", "strongpass123", "Alice"); !errors.Is(err, repository.ErrDuplicateEmail) {
		t.Fatalf("duplicate signup err = %v, want ErrDuplicateEmail", err)
	}

	// Wrong password rejected.
	if _, err := auth.Login(ctx, "alice@example.com", "wrongpassword"); !errors.Is(err, ErrInvalidCredentials) {
		t.Fatalf("wrong password err = %v, want ErrInvalidCredentials", err)
	}

	// Valid login succeeds.
	loginRes, err := auth.Login(ctx, "alice@example.com", "strongpass123")
	if err != nil || loginRes.Token == "" {
		t.Fatalf("Login = (%+v, %v)", loginRes, err)
	}

	// Invalid webhook URL rejected (SSRF guard).
	if _, err := auth.UpdateProfile(ctx, res.User.ID, "Alice", "123456", "http://169.254.169.254/latest"); !errors.Is(err, ErrValidation) {
		t.Fatalf("expected SSRF webhook error, got: %v", err)
	}

	// Valid profile update succeeds.
	updated, err := auth.UpdateProfile(ctx, res.User.ID, "Alice Ops", "1234567890", "https://discord.com/api/webhooks/111/secret")
	if err != nil {
		t.Fatalf("UpdateProfile: %v", err)
	}
	if updated.DiscordUserID != "1234567890" || updated.Name != "Alice Ops" {
		t.Fatalf("updated profile = %+v", updated)
	}
}

func TestResolveServerConfigPresets(t *testing.T) {
	cfg, err := ResolveServerConfig(ServerConfigInput{}, nil)
	if err != nil {
		t.Fatalf("default preset err: %v", err)
	}
	if cfg.Preset != "standard" || cfg.CPUMax != 85 || cfg.Log5xxMax != 5 {
		t.Fatalf("standard preset = %+v", cfg)
	}

	strict, err := ResolveServerConfig(ServerConfigInput{Preset: "strict"}, nil)
	if err != nil || strict.CPUMax != 75 || strict.Log5xxMax != 3 {
		t.Fatalf("strict preset = (%+v, %v)", strict, err)
	}

	badCPU := 150.0
	if _, err := ResolveServerConfig(ServerConfigInput{Preset: "custom", CPUMax: &badCPU}, nil); !errors.Is(err, ErrValidation) {
		t.Fatalf("expected validation error for cpu_max=150, got: %v", err)
	}
}
