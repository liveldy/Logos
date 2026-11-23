package auth

import (
	"errors"
	"strings"
	"testing"

	"logos-server/internal/config"
	"logos-server/internal/db"
)

func TestAuthAnd64MBQuota(t *testing.T) {
	tmp := t.TempDir()
	t.Setenv("LOGOS_DATA_DIR", tmp)
	cfg, err := config.Load(tmp)
	if err != nil {
		t.Fatalf("config.Load: %v", err)
	}
	store, err := db.Open(tmp)
	if err != nil {
		t.Fatalf("db.Open: %v", err)
	}
	defer store.Close()

	svc, err := NewService(cfg, store)
	if err != nil {
		t.Fatalf("NewService: %v", err)
	}

	// 1. Username-only registration MUST be rejected (#8: email registration only)
	if _, _, err := svc.Register(RegisterInput{Mode: "username", Username: "alice_math", Password: "password123"}); err == nil {
		t.Fatalf("expected username-only registration rejection")
	}

	// 2. Register via email + password (+ optional username for dual login)
	u1, tok1, err := svc.Register(RegisterInput{Mode: "email", Username: "alice_math", Email: "alice@example.com", Password: "password123"})
	if err != nil || tok1 == "" || u1.QuotaBytes != DefaultQuotaBytes {
		t.Fatalf("Register email+username failed: err=%v user=%+v", err, u1)
	}
	uidParsed, err := svc.ParseToken(tok1)
	if err != nil || uidParsed != u1.ID {
		t.Fatalf("ParseToken mismatch: %v %s", err, uidParsed)
	}

	// 3. Register via email-only + password
	u2, tok2, err := svc.Register(RegisterInput{Mode: "email", Email: "bob@example.com", Password: "password123"})
	if err != nil || tok2 == "" {
		t.Fatalf("Register email failed: err=%v", err)
	}

	// 4. Login with BOTH username+password AND email+password
	if _, _, err := svc.Login("alice_math", "password123"); err != nil {
		t.Fatalf("Login username failed: %v", err)
	}
	if _, _, err := svc.Login("ALICE@EXAMPLE.COM", "password123"); err != nil {
		t.Fatalf("Login alice email failed: %v", err)
	}
	if _, _, err := svc.Login("BOB@EXAMPLE.COM", "password123"); err != nil {
		t.Fatalf("Login email failed: %v", err)
	}
	if _, _, err := svc.Login("alice_math", "wrong"); err == nil {
		t.Fatalf("expected wrong password rejection")
	}

	// 5. Verify 64MB cloud quota limit check
	if err := svc.CheckQuota(u1.ID, 1024*1024); err != nil {
		t.Fatalf("expected 1MB within 64MB quota, got: %v", err)
	}
	err = svc.CheckQuota(u1.ID, DefaultQuotaBytes+1)
	if err == nil || (!errors.Is(err, ErrQuotaExceeded) && !strings.Contains(err.Error(), "64 MB")) {
		t.Fatalf("expected ErrQuotaExceeded over 64MB, got: %v", err)
	}
	_ = u2
}
