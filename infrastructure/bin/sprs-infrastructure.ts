#!/usr/bin/env node
import 'source-map-support/register';
import * as cdk from 'aws-cdk-lib';
import { SprsInfrastructureStack } from '../lib/sprs-infrastructure-stack';
import { SprsDatabaseStack } from '../lib/sprs-database-stack';
import { SprsApiStack } from '../lib/sprs-api-stack';
import { SprsStorageStack } from '../lib/sprs-storage-stack';
import { SprsSecurityStack } from '../lib/sprs-security-stack';
import { SprsMonitoringStack } from '../lib/sprs-monitoring-stack';

const app = new cdk.App();

// Environment configuration
const env = {
  account: process.env.CDK_DEFAULT_ACCOUNT,
  region: process.env.CDK_DEFAULT_REGION || 'us-east-1',
};

// Project configuration
const projectConfig = {
  projectName: 'sprs',
  environment: 'dev',
  domainName: 'sprs.local', // Change to your domain
  maxAzs: 2,
};

// Create stacks
const securityStack = new SprsSecurityStack(app, 'SprsSecurityStack', {
  env,
  projectConfig,
  description: 'Security and IAM resources for SPRS',
});

const storageStack = new SprsStorageStack(app, 'SprsStorageStack', {
  env,
  projectConfig,
  description: 'S3 storage and backup resources for SPRS',
});

const databaseStack = new SprsDatabaseStack(app, 'SprsDatabaseStack', {
  env,
  projectConfig,
  description: 'DynamoDB and OpenSearch resources for SPRS',
});

const apiStack = new SprsApiStack(app, 'SprsApiStack', {
  env,
  projectConfig,
  description: 'API Gateway and Lambda functions for SPRS',
});

const monitoringStack = new SprsMonitoringStack(app, 'SprsMonitoringStack', {
  env,
  projectConfig,
  description: 'CloudWatch monitoring and alerting for SPRS',
});

const mainStack = new SprsInfrastructureStack(app, 'SprsInfrastructureStack', {
  env,
  projectConfig,
  description: 'Main infrastructure resources for SPRS',
});

// Add stack dependencies
apiStack.addDependency(securityStack);
apiStack.addDependency(storageStack);
apiStack.addDependency(databaseStack);
monitoringStack.addDependency(apiStack);
mainStack.addDependency(monitoringStack);

// Add tags to all stacks
const tags = {
  Project: projectConfig.projectName,
  Environment: projectConfig.environment,
  Owner: 'SPRS Team',
  CostCenter: 'Healthcare',
};

[securityStack, storageStack, databaseStack, apiStack, monitoringStack, mainStack].forEach(stack => {
  Object.entries(tags).forEach(([key, value]) => {
    cdk.Tags.of(stack).add(key, value);
  });
});

app.synth();