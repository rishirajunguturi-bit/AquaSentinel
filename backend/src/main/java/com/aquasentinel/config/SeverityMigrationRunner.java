package com.aquasentinel.config;

import org.springframework.boot.CommandLineRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class SeverityMigrationRunner implements CommandLineRunner {

    private final JdbcTemplate jdbcTemplate;

    public SeverityMigrationRunner(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @Override
    public void run(String... args) {
        jdbcTemplate.update("UPDATE water_issue SET severity = 'MEDIUM' WHERE severity IS NULL");
    }
}
