package com.aquasentinel.entity;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

@Converter(autoApply = true)
public class PriorityConverter implements AttributeConverter<Priority, String> {

    @Override
    public String convertToDatabaseColumn(Priority attribute) {
        return attribute != null ? attribute.name() : null;
    }

    @Override
    public Priority convertToEntityAttribute(String dbData) {
        if (dbData == null || dbData.isBlank()) {
            return null;
        }
        try {
            return Priority.valueOf(dbData.trim().toUpperCase());
        } catch (IllegalArgumentException ex) {
            return Priority.MEDIUM;
        }
    }
}
