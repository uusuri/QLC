package com.qlc.shared.model.entities;

import java.io.Serializable;
import lombok.*;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@EqualsAndHashCode
public class ContestTaskId implements Serializable {
  private Long contestId;
  private short position;
}
