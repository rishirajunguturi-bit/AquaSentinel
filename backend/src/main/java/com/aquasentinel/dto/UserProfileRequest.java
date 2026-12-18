package com.aquasentinel.dto;

import jakarta.validation.constraints.*;
import java.math.BigDecimal;

public class UserProfileRequest {

    @NotBlank(message = "Name is required")
    private String name;

    @NotBlank(message = "Phone is required")
    @Size(max = 30, message = "Phone must be 30 characters or fewer")
    private String phone;

    @NotBlank(message = "Address / Area is required")
    @Size(max = 500, message = "Base address must be 500 characters or fewer")
    private String baseAddress;

    @DecimalMin(value = "-90.0", message = "Latitude must be >= -90")
    @DecimalMax(value = "90.0", message = "Latitude must be <= 90")
    private BigDecimal baseLat;

    @DecimalMin(value = "-180.0", message = "Longitude must be >= -180")
    @DecimalMax(value = "180.0", message = "Longitude must be <= 180")
    private BigDecimal baseLng;

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getPhone() { return phone; }
    public void setPhone(String phone) { this.phone = phone; }
    public String getBaseAddress() { return baseAddress; }
    public void setBaseAddress(String baseAddress) { this.baseAddress = baseAddress; }
    public BigDecimal getBaseLat() { return baseLat; }
    public void setBaseLat(BigDecimal baseLat) { this.baseLat = baseLat; }
    public BigDecimal getBaseLng() { return baseLng; }
    public void setBaseLng(BigDecimal baseLng) { this.baseLng = baseLng; }
}
