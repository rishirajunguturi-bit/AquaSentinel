package com.aquasentinel.controller;

import com.aquasentinel.dto.UserProfileRequest;
import com.aquasentinel.dto.UserProfileResponse;
import com.aquasentinel.dto.UserWarningResponse;
import com.aquasentinel.entity.User;
import com.aquasentinel.repository.UserRepository;
import com.aquasentinel.repository.UserWarningRepository;
import com.aquasentinel.service.AdminService;
import com.aquasentinel.service.FileStorageService;
import com.aquasentinel.service.ProfileCompletionHelper;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@RestController
@RequestMapping("/api/users/me/profile")
public class ProfileController {

    private final UserRepository userRepository;
    private final FileStorageService fileStorageService;
    private UserWarningRepository warningRepository;

    public ProfileController(UserRepository userRepository, FileStorageService fileStorageService) {
        this.userRepository = userRepository;
        this.fileStorageService = fileStorageService;
    }

    @Autowired
    public ProfileController(
            UserRepository userRepository,
            FileStorageService fileStorageService,
            @Autowired(required = false) UserWarningRepository warningRepository) {
        this(userRepository, fileStorageService);
        this.warningRepository = warningRepository;
    }

    @GetMapping
    public ResponseEntity<UserProfileResponse> getMyProfile(Authentication authentication) {
        User user = userRepository.findByEmail(authentication.getName())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));
        return ResponseEntity.ok(toResponse(user));
    }

    @PutMapping
    public ResponseEntity<UserProfileResponse> updateMyProfile(
            @Valid @RequestBody UserProfileRequest request,
            Authentication authentication) {
        User user = userRepository.findByEmail(authentication.getName())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));

        user.setName(request.getName().trim());
        user.setPhone(request.getPhone() != null ? request.getPhone().trim() : null);
        user.setBaseAddress(request.getBaseAddress() != null ? request.getBaseAddress().trim() : null);
        user.setBaseLat(request.getBaseLat());
        user.setBaseLng(request.getBaseLng());

        User saved = userRepository.save(user);
        return ResponseEntity.ok(toResponse(saved));
    }

    @PostMapping(value = "/avatar", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<UserProfileResponse> uploadAvatar(
            @RequestParam("file") MultipartFile file,
            Authentication authentication) {
        User user = userRepository.findByEmail(authentication.getName())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));

        String filename = fileStorageService.storeImage(file);
        user.setAvatarUrl("/api/users/me/profile/avatar/" + filename);
        User saved = userRepository.save(user);
        return ResponseEntity.ok(toResponse(saved));
    }

    @GetMapping("/avatar/{filename}")
    public ResponseEntity<byte[]> getAvatar(@PathVariable String filename) {
        byte[] bytes = fileStorageService.loadImage(filename);
        MediaType type = filename.endsWith(".png") ? MediaType.IMAGE_PNG : MediaType.IMAGE_JPEG;
        return ResponseEntity.ok().contentType(type).body(bytes);
    }

    private UserProfileResponse toResponse(User user) {
        List<UserWarningResponse> warnings = warningRepository != null
                ? warningRepository.findByUserIdOrderByCreatedAtDesc(user.getId()).stream()
                        .map(AdminService::toWarningResponse)
                        .toList()
                : List.of();
        return new UserProfileResponse(
                user.getId(),
                user.getName(),
                user.getEmail(),
                user.getRole().name(),
                user.getPhone(),
                user.getBaseAddress(),
                user.getBaseLat(),
                user.getBaseLng(),
                user.isAssignmentBlocked(),
                user.getAvatarUrl(),
                user.isPrimaryCoordinator(),
                user.getAssignedState(),
                user.getAssignedDistrict(),
                user.getAccountStatus().name(),
                user.getStatusReason(),
                user.getViolationCount(),
                ProfileCompletionHelper.isComplete(user),
                warnings
        );
    }
}
