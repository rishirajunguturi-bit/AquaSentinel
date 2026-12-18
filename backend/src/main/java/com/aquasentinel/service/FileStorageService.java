package com.aquasentinel.service;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.Set;
import java.util.UUID;

@Service
public class FileStorageService {

    private static final long MAX_FILE_SIZE = 5L * 1024 * 1024;
    private static final Set<String> ALLOWED_TYPES = Set.of("image/jpeg", "image/png");
    private final Path uploadRoot = Paths.get("uploads").toAbsolutePath().normalize();

    /**
     * Validates image presence, size limit, and allowed MIME types before processing or storage.
     */
    public void validateImage(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Photo file is required");
        }
        if (file.getSize() > MAX_FILE_SIZE) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Photo must be 5 MB or smaller");
        }
        String contentType = file.getContentType();
        if (contentType == null || !ALLOWED_TYPES.contains(contentType)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Only JPG and PNG photos are allowed");
        }
    }

    public String storeImage(MultipartFile file) {
        validateImage(file);
        String contentType = file.getContentType();
        String ext = "image/png".equals(contentType) ? ".png" : ".jpg";
        String filename = UUID.randomUUID() + ext;

        try {
            Files.createDirectories(uploadRoot);
            Path target = uploadRoot.resolve(filename).normalize();
            Files.copy(file.getInputStream(), target);
            return filename;
        } catch (IOException ex) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Failed to store photo");
        }
    }

    public byte[] loadImage(String filename) {
        try {
            Path target = uploadRoot.resolve(filename).normalize();
            if (!target.startsWith(uploadRoot) || !Files.exists(target)) {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Photo not found");
            }
            return Files.readAllBytes(target);
        } catch (IOException ex) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Failed to read photo");
        }
    }
}
