package com.aquasentinel.dto;

import com.aquasentinel.entity.IssueStatus;
import jakarta.validation.constraints.NotNull;

public class UpdateWorkOrderStatusRequest {

    @NotNull(message = "Status is required")
    private IssueStatus status;

    private String note;

    public IssueStatus getStatus() { return status; }
    public void setStatus(IssueStatus status) { this.status = status; }
    public String getNote() { return note; }
    public void setNote(String note) { this.note = note; }
}
