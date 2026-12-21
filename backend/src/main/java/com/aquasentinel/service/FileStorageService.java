package com.aquasentinel.service;

import com.aquasentinel.entity.StoredFile;
import com.aquasentinel.repository.StoredFileRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@Service
public class FileStorageService {

    private static final long MAX_FILE_SIZE = 5L * 1024 * 1024;
    private static final Set<String> ALLOWED_TYPES = Set.of("image/jpeg", "image/png");
    private static final int MAX_MEMORY_CACHE_FILES = 40;

    private final Path uploadRoot = Paths.get("uploads").toAbsolutePath().normalize();
    private StoredFileRepository storedFileRepository;

    private final Map<String, byte[]> memoryCache = Collections.synchronizedMap(
            new LinkedHashMap<>(MAX_MEMORY_CACHE_FILES + 1, 0.75f, true) {
                @Override
                protected boolean removeEldestEntry(Map.Entry<String, byte[]> eldest) {
                    return size() > MAX_MEMORY_CACHE_FILES;
                }
            }
    );

    public FileStorageService() {
    }

    @Autowired(required = false)
    public void setStoredFileRepository(StoredFileRepository storedFileRepository) {
        this.storedFileRepository = storedFileRepository;
    }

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
            byte[] bytes = file.getBytes();

            if (storedFileRepository != null) {
                StoredFile entity = new StoredFile();
                entity.setFilename(filename);
                entity.setContentType(contentType);
                entity.setSizeBytes(bytes.length);
                entity.setData(bytes);
                storedFileRepository.save(entity);
            }

            try {
                Files.createDirectories(uploadRoot);
                Path target = uploadRoot.resolve(filename).normalize();
                if (target.startsWith(uploadRoot)) {
                    Files.write(target, bytes);
                }
            } catch (IOException diskEx) {
                if (storedFileRepository == null) {
                    throw diskEx;
                }
            }

            memoryCache.put(filename, bytes);
            return filename;
        } catch (IOException ex) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Failed to store photo");
        }
    }

    public byte[] loadImage(String filename) {
        Path target = uploadRoot.resolve(filename).normalize();
        if (!target.startsWith(uploadRoot)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Photo not found");
        }

        byte[] cached = memoryCache.get(filename);
        if (cached != null) {
            return cached;
        }

        try {
            if (Files.exists(target)) {
                byte[] diskBytes = Files.readAllBytes(target);
                memoryCache.put(filename, diskBytes);
                return diskBytes;
            }
        } catch (IOException ex) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Failed to read photo");
        }

        if (storedFileRepository != null) {
            Optional<StoredFile> dbFile = storedFileRepository.findById(filename);
            if (dbFile.isPresent() && dbFile.get().getData() != null) {
                byte[] bytes = dbFile.get().getData();
                memoryCache.put(filename, bytes);
                try {
                    Files.createDirectories(uploadRoot);
                    Files.write(target, bytes);
                } catch (IOException ignored) {
                    // Database read succeeded; local warm-cache write is best-effort
                }
                return bytes;
            }
        }

        throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Photo not found");
    }
}
