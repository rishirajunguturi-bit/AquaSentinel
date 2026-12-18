package com.aquasentinel.dto;

import com.aquasentinel.entity.Priority;

public class TriageRequest {

    private Priority priority;
    private Long duplicateOf;
    private String note;

    public Priority getPriority() { return priority; }
    public void setPriority(Priority priority) { this.priority = priority; }
    public Long getDuplicateOf() { return duplicateOf; }
    public void setDuplicateOf(Long duplicateOf) { this.duplicateOf = duplicateOf; }
    public String getNote() { return note; }
    public void setNote(String note) { this.note = note; }
}
