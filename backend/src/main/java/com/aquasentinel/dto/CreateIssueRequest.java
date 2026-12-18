package com.aquasentinel.dto;

import com.aquasentinel.entity.IssueCategory;
import com.aquasentinel.entity.Priority;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.Instant;

public class CreateIssueRequest {

    @NotNull(message = "Category is required")
    private IssueCategory category;

    @NotBlank(message = "Description is required")
    private String description;

    @NotNull(message = "Latitude is required")
    @DecimalMin(value = "-90.0", message = "Latitude must be >= -90")
    @DecimalMax(value = "90.0", message = "Latitude must be <= 90")
    private BigDecimal latitude;

    @NotNull(message = "Longitude is required")
    @DecimalMin(value = "-180.0", message = "Longitude must be >= -180")
    @DecimalMax(value = "180.0", message = "Longitude must be <= 180")
    private BigDecimal longitude;

    @NotBlank(message = "Address is required")
    private String address;

    private String landmark;

    @NotNull(message = "Observed time is required")
    @PastOrPresent(message = "Observed time cannot be in the future")
    private Instant observedAt;

    @NotNull(message = "Severity is required")
    private Priority severity;

    public IssueCategory getCategory() { return category; }
    public void setCategory(IssueCategory category) { this.category = category; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public BigDecimal getLatitude() { return latitude; }
    public void setLatitude(BigDecimal latitude) { this.latitude = latitude; }
    public BigDecimal getLongitude() { return longitude; }
    public void setLongitude(BigDecimal longitude) { this.longitude = longitude; }
    public String getAddress() { return address; }
    public void setAddress(String address) { this.address = address; }
    public String getLandmark() { return landmark; }
    public void setLandmark(String landmark) { this.landmark = landmark; }
    public Instant getObservedAt() { return observedAt; }
    public void setObservedAt(Instant observedAt) { this.observedAt = observedAt; }
    public Priority getSeverity() { return severity; }
    public void setSeverity(Priority severity) { this.severity = severity; }
}
