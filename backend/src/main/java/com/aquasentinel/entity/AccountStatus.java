package com.aquasentinel.entity;

/**
 * Account lifecycle state controlled by Primary Coordinator moderation and 3-strike fake-report enforcement.
 */
public enum AccountStatus {
    ACTIVE,
    SUSPENDED,
    BANNED
}
