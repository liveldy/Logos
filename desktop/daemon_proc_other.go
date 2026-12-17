//go:build !windows

package main

func acquireDaemonMutex() (uintptr, bool) { return 1, true }
func releaseDaemonMutex(uintptr)         {}
func spawnDetachedSchedulerDaemon() error { return nil }
func terminateProcessByPID(int)          {}
