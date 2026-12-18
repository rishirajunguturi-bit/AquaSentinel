package com.aquasentinel.service;

import com.aquasentinel.entity.User;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

/**
 * Shared check requiring every user role to provide phone number and address before taking operational actions.
 */
public final class ProfileCompletionHelper {

    private ProfileCompletionHelper() {}

    public static boolean isComplete(User user) {
        return user != null
                && user.getPhone() != null && !user.getPhone().isBlank()
                && user.getBaseAddress() != null && !user.getBaseAddress().isBlank();
    }

    public static void assertComplete(User user) {
        if (!isComplete(user)) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Please complete your profile (phone number and address) before performing this action."
            );
        }
    }
}
