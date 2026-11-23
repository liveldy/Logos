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

	// 1. Register via username + password
	u1, tok1, err := svc.Register(RegisterInput{Mode: "username", Username: "alice_math", Password: "password123"})
	if err != nil || tok1 == "" || u1.QuotaBytes != DefaultQuotaBytes {
		t.Fatalf("Register username failed: err=%v user=%+v", err, u1)
	}
	uidParsed, err := svc.ParseToken(tok1)
	if err != nil || uidParsed != u1.ID {
		t.Fatalf("ParseToken mismatch: %v %s", err, uidParsed)
	}

	// 2. Register via email + password (without SMTP configured -> allows email mode, with SMTP -> requires verified code)
	u2, tok2, err := svc.Register(RegisterInput{Mode: "email", Email: "bob@example.com", Password: "password123"})
	if err != nil || tok2 == "" {
		t.Fatalf("Register email failed: err=%v", err)
	}

	// 3. Login with username OR email
	if _, _, err := svc.Login("alice_math", "password123"); err != nil {
		t.Fatalf("Login username failed: %v", err)
	}
	if _, _, err := svc.Login("BOB@EXAMPLE.COM", "password123"); err != nil {
		t.Fatalf("Login email failed: %v", err)
	}
	if _, _, err := svc.Login("alice_math", "wrong"); err == nil {
		t.Fatalf("expected wrong password rejection")
	}

	// 4. Verify 64MB cloud quota limit check
	if err := svc.CheckQuota(u1.ID, 1024*1024); err != nil {
		t.Fatalf("expected 1MB within 64MB quota, got: %v", err)
	}
	err = svc.CheckQuota(u1.ID, DefaultQuotaBytes+1)
	if err == nil || (!errors.Is(err, ErrQuotaExceeded) && !strings.Contains(err.Error(), "64 MB")) {
		t.Fatalf("expected ErrQuotaExceeded over 64MB, got: %v", err)
	}
	_ = u2
}
