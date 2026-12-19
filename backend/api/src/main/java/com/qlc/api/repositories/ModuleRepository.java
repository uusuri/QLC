package com.qlc.api.repositories;

import org.springframework.data.jpa.repository.JpaRepository;

import com.qlc.shared.model.entities.Module;

import java.util.List;

public interface ModuleRepository extends JpaRepository<Module, Long> {
  List<Module> findByCourseIdOrderByPositionAsc(Long courseId);
}
