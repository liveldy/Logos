//go:build windows

package main

import (
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"syscall"
	"unsafe"
)

var (
	modKernel32Daemon = syscall.NewLazyDLL("kernel32.dll")
	procCreateMutexW  = modKernel32Daemon.NewProc("CreateMutexW")
	modShell32Launch  = syscall.NewLazyDLL("shell32.dll")
	procShellExecuteW = modShell32Launch.NewProc("ShellExecuteW")
)

func launchDetachedExecutable(exePath string) error {
	verbPtr, err := syscall.UTF16PtrFromString("open")
	if err != nil {
		return err
	}
	filePtr, err := syscall.UTF16PtrFromString(exePath)
	if err != nil {
		return err
	}
	dirPtr, _ := syscall.UTF16PtrFromString(filepath.Dir(exePath))
	const swShownormal = 1
	ret, _, callErr := procShellExecuteW.Call(
		0,
		uintptr(unsafe.Pointer(verbPtr)),
		uintptr(unsafe.Pointer(filePtr)),
		0,
		uintptr(unsafe.Pointer(dirPtr)),
		uintptr(swShownormal),
	)
	if ret <= 32 {
		cmd := exec.Command("cmd", "/c", "start", "", exePath)
		cmd.Dir = filepath.Dir(exePath)
		cmd.SysProcAttr = &syscall.SysProcAttr{
			CreationFlags: 0x08000000 | 0x00000008 | 0x00000200 | 0x01000000, // CREATE_NO_WINDOW | DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP | CREATE_BREAKAWAY_FROM_JOB
			HideWindow:    true,
		}
		if sErr := cmd.Start(); sErr != nil {
			return fmt.Errorf("ShellExecuteW code=%d (%v), fallback failed: %w", ret, callErr, sErr)
		}
		_ = cmd.Process.Release()
	}
	return nil
}

const errorAlreadyExists = 183

func acquireDaemonMutex() (uintptr, bool) {
	name, err := syscall.UTF16PtrFromString("Local\\" + editionSingleInstanceID + ".scheduler_daemon")
	if err != nil {
		return 0, false
	}
	h, _, lastErr := procCreateMutexW.Call(0, 1, uintptr(unsafe.Pointer(name)))
	if h == 0 {
		return 0, false
	}
	if errno, ok := lastErr.(syscall.Errno); ok && errno == errorAlreadyExists {
		_ = syscall.CloseHandle(syscall.Handle(h))
		return 0, false
	}
	return h, true
}

func releaseDaemonMutex(h uintptr) {
	if h != 0 {
		_ = syscall.CloseHandle(syscall.Handle(h))
	}
}

func spawnDetachedSchedulerDaemon() error {
	exePath, err := os.Executable()
	if err != nil {
		return err
	}
	cmd := exec.Command(exePath, "--scheduler-daemon")
	cmd.Dir = filepath.Dir(exePath)
	cmd.SysProcAttr = &syscall.SysProcAttr{
		CreationFlags: 0x08000000 | 0x00000008, // CREATE_NO_WINDOW | DETACHED_PROCESS
		HideWindow:    true,
	}
	if err := cmd.Start(); err != nil {
		return fmt.Errorf("start daemon: %w", err)
	}
	_ = cmd.Process.Release()
	return nil
}

func terminateProcessByPID(pid int) {
	if pid <= 0 {
		return
	}
	if p, err := os.FindProcess(pid); err == nil {
		_ = p.Kill()
	}
}
