package com.qlc.shared.model.entities;

import java.io.Serializable;
import lombok.*;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@EqualsAndHashCode
public class ContestParticipantId implements Serializable {
  private Long contestId;
  private Long userId;
}
