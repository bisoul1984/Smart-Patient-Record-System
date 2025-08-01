# SPRS Deployment Guide

## Overview

This guide provides step-by-step instructions for deploying the Smart Patient Record System (SPRS) on AWS. The deployment process is automated and designed to be completed in under 30 minutes.

## Prerequisites

### 1. AWS Account Setup
- AWS account with Free Tier access
- AWS CLI installed and configured
- Appropriate permissions for AWS services

### 2. Development Environment
- Node.js 18+ installed
- Git installed
- Code editor (VS Code recommended)

### 3. Required Permissions
```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "cloudformation:*",
        "lambda:*",
        "dynamodb:*",
        "s3:*",
        "apigateway:*",
        "cognito-idp:*",
        "iam:*",
        "cloudwatch:*",
        "sns:*",
        "opensearch:*",
        "iot:*",
        "events:*",
        "logs:*",
        "kms:*"
      ],
      "Resource": "*"
    }
  ]
}
```

## Quick Start Deployment

### Step 1: Clone and Setup
```bash
# Clone the repository
git clone <repository-url>
cd smart-patient-record-system

# Make deployment script executable
chmod +x deploy.sh

# Run the deployment
./deploy.sh
```

### Step 2: Verify Deployment
```bash
# Check deployment status
./deploy.sh status

# View deployment outputs
aws cloudformation describe-stacks --stack-name sprs-dev-infrastructure --query 'Stacks[0].Outputs'
```

## Detailed Deployment Process

### Phase 1: Infrastructure Setup

#### 1.1 Bootstrap CDK (First-time only)
```bash
cd infrastructure
npm install
cdk bootstrap
```

#### 1.2 Deploy Infrastructure Stacks
```bash
# Deploy all stacks
cdk deploy --all --require-approval never

# Or deploy individual stacks
cdk deploy SprsSecurityStack
cdk deploy SprsStorageStack
cdk deploy SprsDatabaseStack
cdk deploy SprsApiStack
cdk deploy SprsMonitoringStack
cdk deploy SprsInfrastructureStack
```

#### 1.3 Verify Infrastructure
```bash
# Check stack status
aws cloudformation list-stacks --stack-status-filter CREATE_COMPLETE UPDATE_COMPLETE

# Verify resources
aws dynamodb list-tables
aws s3 ls
aws lambda list-functions
```

### Phase 2: Backend Deployment

#### 2.1 Build Backend
```bash
cd backend
npm install
npm run build
```

#### 2.2 Deploy Lambda Functions
```bash
# Deploy all functions
npm run deploy

# Or deploy individually
aws lambda update-function-code --function-name sprs-dev-patient-registration --zip-file fileb://dist/functions/patient-registration.zip
```

#### 2.3 Test Backend Services
```bash
# Test health endpoint
curl -X GET https://your-api-gateway-url/dev/health

# Test patient registration
curl -X POST https://your-api-gateway-url/dev/patients \
  -H "Content-Type: application/json" \
  -d '{
    "firstName": "Test",
    "lastName": "Patient",
    "dateOfBirth": "1990-01-01",
    "gender": "male",
    "phoneNumber": "+251911234567",
    "nationalId": "1234567890",
    "hospitalId": "HOSP001",
    "registeredBy": "admin"
  }'
```

### Phase 3: Frontend Deployment

#### 3.1 Build Frontend
```bash
cd frontend
npm install
npm run build
```

#### 3.2 Deploy to S3
```bash
# The CDK deployment automatically handles this
# Manual deployment if needed:
aws s3 sync build/ s3://sprs-dev-public-account-id --delete
aws cloudfront create-invalidation --distribution-id YOUR_DISTRIBUTION_ID --paths "/*"
```

#### 3.3 Configure Environment Variables
```bash
# Update frontend environment
cd frontend
echo "REACT_APP_API_URL=https://your-api-gateway-url/dev" > .env.production
echo "REACT_APP_REGION=us-east-1" >> .env.production
```

### Phase 4: Configuration and Testing

#### 4.1 Configure Cognito Users
```bash
# Create admin user
aws cognito-idp admin-create-user \
  --user-pool-id YOUR_USER_POOL_ID \
  --username admin \
  --temporary-password Admin123! \
  --user-attributes Name=email,Value=admin@sprs.local

# Set permanent password
aws cognito-idp admin-set-user-password \
  --user-pool-id YOUR_USER_POOL_ID \
  --username admin \
  --password Admin123! \
  --permanent
```

#### 4.2 Configure SNS Notifications
```bash
# Subscribe to notifications
aws sns subscribe \
  --topic-arn YOUR_SNS_TOPIC_ARN \
  --protocol email \
  --notification-endpoint admin@sprs.local
```

#### 4.3 Test Complete System
```bash
# 1. Access frontend
open https://your-cloudfront-domain.com

# 2. Login with admin credentials
# 3. Register a test patient
# 4. Upload a test document
# 5. Search for the patient
```

## Environment-Specific Configurations

### Development Environment
```bash
# Environment variables
export ENVIRONMENT=dev
export PROJECT_NAME=sprs
export REGION=us-east-1
export DOMAIN_NAME=sprs.local

# Deploy with development settings
./deploy.sh infrastructure
```

### Production Environment
```bash
# Environment variables
export ENVIRONMENT=prod
export PROJECT_NAME=sprs
export REGION=us-east-1
export DOMAIN_NAME=your-domain.com

# Deploy with production settings
./deploy.sh infrastructure
```

## Monitoring and Maintenance

### 1. CloudWatch Dashboard
- Access: AWS Console > CloudWatch > Dashboards
- Monitor: Lambda errors, API latency, DynamoDB capacity
- Alerts: Set up for cost and performance thresholds

### 2. Cost Monitoring
```bash
# Set up budget alerts
aws budgets create-budget \
  --account-id $ACCOUNT_ID \
  --budget '{
    "BudgetName": "SPRS-Monthly-Budget",
    "BudgetLimit": {
      "Amount": "10.00",
      "Unit": "USD"
    },
    "TimeUnit": "MONTHLY",
    "BudgetType": "COST"
  }'
```

### 3. Log Monitoring
```bash
# View Lambda logs
aws logs describe-log-groups --log-group-name-prefix "/aws/lambda/sprs"

# View API Gateway logs
aws logs describe-log-groups --log-group-name-prefix "/aws/apigateway"
```

## Troubleshooting

### Common Issues

#### 1. CDK Bootstrap Error
```bash
# Solution: Bootstrap CDK
cdk bootstrap aws://ACCOUNT-ID/REGION
```

#### 2. Lambda Deployment Error
```bash
# Solution: Check IAM permissions
aws iam get-role --role-name sprs-dev-lambda-execution

# Solution: Update function code manually
aws lambda update-function-code --function-name FUNCTION_NAME --zip-file fileb://path/to/zip
```

#### 3. API Gateway CORS Error
```bash
# Solution: Update CORS configuration
aws apigateway update-rest-api --rest-api-id API_ID --patch-operations op=replace,path=/cors,value=true
```

#### 4. DynamoDB Permission Error
```bash
# Solution: Check table permissions
aws dynamodb describe-table --table-name sprs-dev-patients
```

### Debug Commands
```bash
# Check stack events
aws cloudformation describe-stack-events --stack-name sprs-dev-infrastructure

# Check Lambda function status
aws lambda get-function --function-name sprs-dev-patient-registration

# Check API Gateway deployment
aws apigateway get-deployment --rest-api-id API_ID --deployment-id DEPLOYMENT_ID
```

## Security Configuration

### 1. SSL/TLS Setup
```bash
# Request SSL certificate
aws acm request-certificate \
  --domain-name your-domain.com \
  --validation-method DNS

# Update CloudFront distribution
aws cloudfront update-distribution \
  --id DISTRIBUTION_ID \
  --distribution-config file://cloudfront-config.json
```

### 2. WAF Configuration
```bash
# Create WAF web ACL
aws wafv2 create-web-acl \
  --name SPRS-WebACL \
  --scope REGIONAL \
  --default-action Allow={} \
  --visibility-config SampledRequestsEnabled=true,CloudWatchMetricsEnabled=true,MetricName=SPRSWebACLMetric
```

### 3. Backup Configuration
```bash
# Enable DynamoDB point-in-time recovery
aws dynamodb update-continuous-backups \
  --table-name sprs-dev-patients \
  --point-in-time-recovery-specification PointInTimeRecoveryEnabled=true
```

## Performance Optimization

### 1. Lambda Optimization
```bash
# Update Lambda memory allocation
aws lambda update-function-configuration \
  --function-name sprs-dev-patient-registration \
  --memory-size 1024

# Enable Lambda provisioned concurrency
aws lambda put-provisioned-concurrency-config \
  --function-name sprs-dev-patient-registration \
  --qualifier $LATEST \
  --provisioned-concurrent-executions 10
```

### 2. DynamoDB Optimization
```bash
# Enable DAX for read-heavy workloads
aws dax create-cluster \
  --cluster-name sprs-dax-cluster \
  --node-type dax.t3.small \
  --replication-factor 1
```

### 3. CloudFront Optimization
```bash
# Update cache behaviors
aws cloudfront update-distribution \
  --id DISTRIBUTION_ID \
  --distribution-config file://optimized-cache-config.json
```

## Rollback Procedures

### 1. Infrastructure Rollback
```bash
# Rollback to previous stack version
aws cloudformation rollback-stack --stack-name sprs-dev-infrastructure

# Or destroy and redeploy
cdk destroy --all
cdk deploy --all
```

### 2. Application Rollback
```bash
# Rollback Lambda functions
aws lambda update-function-code \
  --function-name sprs-dev-patient-registration \
  --zip-file fileb://previous-version.zip

# Rollback frontend
aws s3 sync previous-build/ s3://sprs-dev-public-account-id --delete
```

## Post-Deployment Checklist

- [ ] All CloudFormation stacks deployed successfully
- [ ] Lambda functions responding to test requests
- [ ] API Gateway endpoints accessible
- [ ] Frontend application loading correctly
- [ ] User authentication working
- [ ] Patient registration functional
- [ ] Document upload working
- [ ] Search functionality operational
- [ ] CloudWatch dashboards populated
- [ ] SNS notifications configured
- [ ] Budget alerts set up
- [ ] SSL certificate configured
- [ ] Backup procedures tested
- [ ] Performance monitoring active
- [ ] Security groups configured
- [ ] IAM roles and policies verified

## Support and Maintenance

### 1. Regular Maintenance Tasks
- Monitor CloudWatch metrics daily
- Review cost reports weekly
- Update security patches monthly
- Test backup and recovery quarterly

### 2. Scaling Considerations
- Monitor DynamoDB capacity
- Watch Lambda execution times
- Track API Gateway usage
- Monitor S3 storage growth

### 3. Support Contacts
- AWS Support: For infrastructure issues
- Development Team: For application issues
- Hospital IT: For user access issues

## Conclusion

The SPRS deployment process is designed to be automated, reliable, and cost-effective. Following this guide ensures a successful deployment that meets all requirements for security, performance, and scalability.

For additional support or questions, refer to the project documentation or contact the development team.