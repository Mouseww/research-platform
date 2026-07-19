export interface Policy {
  id: string;
  name: string;
  description: string;
  rules: PolicyRule[];
  priority: number;
  enabled: boolean;
}

export interface PolicyRule {
  type: 'allow' | 'deny';
  resource: string;
  action: string;
  conditions?: PolicyCondition[];
}

export interface PolicyCondition {
  field: string;
  operator: 'eq' | 'ne' | 'gt' | 'lt' | 'in' | 'contains' | 'matches';
  value: any;
}

export interface PolicyContext {
  userId: string;
  userRole: string;
  tenantId?: string;
  projectId?: string;
  sessionId?: string;
  resource: string;
  action: string;
  metadata?: Record<string, any>;
}

export interface PolicyResult {
  allowed: boolean;
  reason?: string;
  appliedPolicy?: string;
}

export class PolicyEngine {
  private policies: Map<string, Policy> = new Map();

  /**
   * Register a policy
   */
  registerPolicy(policy: Policy): void {
    this.policies.set(policy.id, policy);
    console.log(`[PolicyEngine] Registered policy: ${policy.name}`);
  }

  /**
   * Remove a policy
   */
  removePolicy(policyId: string): void {
    this.policies.delete(policyId);
    console.log(`[PolicyEngine] Removed policy: ${policyId}`);
  }

  /**
   * Evaluate if an action is allowed based on policies
   */
  evaluate(context: PolicyContext): PolicyResult {
    // Get applicable policies, sorted by priority
    const applicablePolicies = Array.from(this.policies.values())
      .filter((p) => p.enabled)
      .sort((a, b) => b.priority - a.priority);

    // Default to deny if no policies apply
    let result: PolicyResult = {
      allowed: false,
      reason: 'No applicable policy found',
    };

    for (const policy of applicablePolicies) {
      const policyResult = this.evaluatePolicy(policy, context);
      
      if (policyResult.matched) {
        result = {
          allowed: policyResult.allowed,
          reason: policyResult.reason,
          appliedPolicy: policy.name,
        };
        
        // Stop at first matching policy
        break;
      }
    }

    return result;
  }

  /**
   * Evaluate a single policy
   */
  private evaluatePolicy(
    policy: Policy,
    context: PolicyContext
  ): { matched: boolean; allowed: boolean; reason?: string } {
    for (const rule of policy.rules) {
      if (this.matchesRule(rule, context)) {
        return {
          matched: true,
          allowed: rule.type === 'allow',
          reason: rule.type === 'allow'
            ? `Allowed by policy: ${policy.name}`
            : `Denied by policy: ${policy.name}`,
        };
      }
    }

    return { matched: false, allowed: false };
  }

  /**
   * Check if a rule matches the context
   */
  private matchesRule(rule: PolicyRule, context: PolicyContext): boolean {
    // Check resource and action
    if (!this.matchesPattern(rule.resource, context.resource)) {
      return false;
    }

    if (!this.matchesPattern(rule.action, context.action)) {
      return false;
    }

    // Check conditions
    if (rule.conditions) {
      for (const condition of rule.conditions) {
        if (!this.evaluateCondition(condition, context)) {
          return false;
        }
      }
    }

    return true;
  }

  /**
   * Check if a pattern matches a value (supports wildcards)
   */
  private matchesPattern(pattern: string, value: string): boolean {
    if (pattern === '*') {
      return true;
    }

    if (pattern.includes('*')) {
      const regex = new RegExp('^' + pattern.replace(/\*/g, '.*') + '$');
      return regex.test(value);
    }

    return pattern === value;
  }

  /**
   * Evaluate a condition
   */
  private evaluateCondition(condition: PolicyCondition, context: PolicyContext): boolean {
    const fieldValue = this.getFieldValue(condition.field, context);

    switch (condition.operator) {
      case 'eq':
        return fieldValue === condition.value;
      case 'ne':
        return fieldValue !== condition.value;
      case 'gt':
        return fieldValue > condition.value;
      case 'lt':
        return fieldValue < condition.value;
      case 'in':
        return Array.isArray(condition.value) && condition.value.includes(fieldValue);
      case 'contains':
        return String(fieldValue).includes(String(condition.value));
      case 'matches':
        return new RegExp(condition.value).test(String(fieldValue));
      default:
        return false;
    }
  }

  /**
   * Get field value from context
   */
  private getFieldValue(field: string, context: PolicyContext): any {
    const parts = field.split('.');
    let value: any = context;

    for (const part of parts) {
      if (value && typeof value === 'object' && part in value) {
        value = value[part];
      } else {
        return undefined;
      }
    }

    return value;
  }

  /**
   * Get all policies
   */
  getPolicies(): Policy[] {
    return Array.from(this.policies.values());
  }

  /**
   * Get policy by ID
   */
  getPolicy(policyId: string): Policy | undefined {
    return this.policies.get(policyId);
  }

  /**
   * Enable/disable a policy
   */
  setPolilcyEnabled(policyId: string, enabled: boolean): void {
    const policy = this.policies.get(policyId);
    if (policy) {
      policy.enabled = enabled;
      console.log(`[PolicyEngine] Policy ${policyId} ${enabled ? 'enabled' : 'disabled'}`);
    }
  }

  /**
   * Load default policies
   */
  loadDefaultPolicies(): void {
    // Admin full access
    this.registerPolicy({
      id: 'admin-full-access',
      name: 'Admin Full Access',
      description: 'Administrators have full access to all resources',
      priority: 100,
      enabled: true,
      rules: [
        {
          type: 'allow',
          resource: '*',
          action: '*',
          conditions: [
            {
              field: 'userRole',
              operator: 'eq',
              value: 'admin',
            },
          ],
        },
      ],
    });

    // Users can manage their own sessions
    this.registerPolicy({
      id: 'user-own-sessions',
      name: 'User Own Sessions',
      description: 'Users can manage their own sessions',
      priority: 50,
      enabled: true,
      rules: [
        {
          type: 'allow',
          resource: 'session',
          action: '*',
          conditions: [
            {
              field: 'userId',
              operator: 'eq',
              value: 'context.userId',
            },
          ],
        },
      ],
    });

    // Users can access projects in their tenant
    this.registerPolicy({
      id: 'tenant-project-access',
      name: 'Tenant Project Access',
      description: 'Users can access projects in their tenant',
      priority: 50,
      enabled: true,
      rules: [
        {
          type: 'allow',
          resource: 'project',
          action: 'read',
          conditions: [
            {
              field: 'tenantId',
              operator: 'eq',
              value: 'context.tenantId',
            },
          ],
        },
      ],
    });

    // PI can manage projects
    this.registerPolicy({
      id: 'pi-project-management',
      name: 'PI Project Management',
      description: 'Principal Investigators can manage projects',
      priority: 60,
      enabled: true,
      rules: [
        {
          type: 'allow',
          resource: 'project',
          action: '*',
          conditions: [
            {
              field: 'userRole',
              operator: 'eq',
              value: 'pi',
            },
          ],
        },
      ],
    });

    // Deny guest access to sensitive operations
    this.registerPolicy({
      id: 'guest-restrictions',
      name: 'Guest Restrictions',
      description: 'Guests have limited access',
      priority: 70,
      enabled: true,
      rules: [
        {
          type: 'deny',
          resource: '*',
          action: 'delete',
          conditions: [
            {
              field: 'userRole',
              operator: 'eq',
              value: 'guest',
            },
          ],
        },
        {
          type: 'deny',
          resource: '*',
          action: 'create',
          conditions: [
            {
              field: 'userRole',
              operator: 'eq',
              value: 'guest',
            },
          ],
        },
      ],
    });

    console.log('[PolicyEngine] Loaded default policies');
  }
}

// Singleton instance
export const policyEngine = new PolicyEngine();
