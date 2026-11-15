package com.qlc.api.controllers;

import com.athaydes.javanna.Javanna;
import com.qlc.api.monitoring.MonitoringTimed;
import com.qlc.api.monitoring.MonitoringTimedAspect;
import java.util.HashMap;
import java.util.Map;
import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.aspectj.lang.annotation.Pointcut;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

@Aspect
@Component
public class ProfilerController {

  private static Map<String, Object> timedAnnotationData = new HashMap<>();

  static {
    double[] percentiles = { 0.90, 0.95, 0.9999 };
    timedAnnotationData.put("histogram", true);
    timedAnnotationData.put("percentiles", percentiles);
  }

  private final MonitoringTimedAspect timedAspect;

  private static final MonitoringTimed timed = Javanna.createAnnotation(MonitoringTimed.class, timedAnnotationData);

  private static final Logger logger = LoggerFactory.getLogger(ProfilerController.class);

  ProfilerController(MonitoringTimedAspect timedAspect) {
    this.timedAspect = timedAspect;
  }

  @Pointcut("execution(* com.qlc.controllers..*.*(..))")
  public void controller() {
  }

  @Around("controller()")
  public Object profile(ProceedingJoinPoint pjp) throws Throwable {
    logger.hashCode();
    return timedAspect.timeThisMethod(pjp, timed);
  }
}
