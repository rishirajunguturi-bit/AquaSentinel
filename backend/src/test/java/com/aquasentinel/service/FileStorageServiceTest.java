package com.aquasentinel.service;

import com.aquasentinel.entity.StoredFile;
import com.aquasentinel.repository.StoredFileRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockMultipartFile;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class FileStorageServiceTest {

    @Mock
    private StoredFileRepository storedFileRepository;

    @Test
    void storeImage_persistsBytesInDatabase_andLoadImageFallsBackToDatabaseWhenDiskMissing() throws Exception {
        FileStorageService service = new FileStorageService();
        service.setStoredFileRepository(storedFileRepository);

        when(storedFileRepository.save(any(StoredFile.class))).thenAnswer(inv -> inv.getArgument(0));

        byte[] bytes = new byte[]{1, 2, 3, 4, 5, 6};
        MockMultipartFile file = new MockMultipartFile("file", "leak.jpg", "image/jpeg", bytes);

        String filename = service.storeImage(file);

        ArgumentCaptor<StoredFile> captor = ArgumentCaptor.forClass(StoredFile.class);
        verify(storedFileRepository).save(captor.capture());
        assertEquals(filename, captor.getValue().getFilename());
        assertArrayEquals(bytes, captor.getValue().getData());

        // Simulate reading from another machine where memory cache and local disk do not have the file
        Path diskCopy = Paths.get("uploads").toAbsolutePath().normalize().resolve(filename);
        Files.deleteIfExists(diskCopy);

        FileStorageService secondInstance = new FileStorageService();
        secondInstance.setStoredFileRepository(storedFileRepository);
        when(storedFileRepository.findById(filename)).thenReturn(Optional.of(captor.getValue()));

        byte[] loaded = secondInstance.loadImage(filename);
        assertArrayEquals(bytes, loaded);

        Files.deleteIfExists(diskCopy);
    }
}
