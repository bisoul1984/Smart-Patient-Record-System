import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch';
import * as cloudwatchActions from 'aws-cdk-lib/aws-cloudwatch-actions';
import * as sns from 'aws-cdk-lib/aws-sns';
import * as subscriptions from 'aws-cdk-lib/aws-sns-subscriptions';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as iam from 'aws-cdk-lib/aws-iam';

export interface SprsMonitoringStackProps extends cdk.StackProps {
  projectConfig: {
    projectName: string;
    environment: string;
    domainName: string;
    maxAzs: number;
  };
}

export class SprsMonitoringStack extends cdk.Stack {
  public readonly monitoringTopic: sns.Topic;
  public readonly dashboard: cloudwatch.Dashboard;

  constructor(scope: Construct, id: string, props: SprsMonitoringStackProps) {
    super(scope, id, props);

    const { projectConfig } = props;

    // SNS Topic for monitoring alerts
    this.monitoringTopic = new sns.Topic(this, 'SprsMonitoringTopic', {
      topicName: `${projectConfig.projectName}-${projectConfig.environment}-monitoring`,
      displayName: 'SPRS Monitoring Alerts',
    });

    // Add email subscription for monitoring alerts
    this.monitoringTopic.addSubscription(
      new subscriptions.EmailSubscription('admin@sprs.local')
    );

    // CloudWatch Dashboard
    this.dashboard = new cloudwatch.Dashboard(this, 'SprsDashboard', {
      dashboardName: `${projectConfig.projectName}-${projectConfig.environment}-dashboard`,
    });

    // Lambda Metrics
    const lambdaErrors = new cloudwatch.Metric({
      namespace: 'AWS/Lambda',
      metricName: 'Errors',
      statistic: 'Sum',
      period: cdk.Duration.minutes(5),
      dimensionsMap: {
        FunctionName: `${projectConfig.projectName}-${projectConfig.environment}-patient-registration`,
      },
    });

    const lambdaDuration = new cloudwatch.Metric({
      namespace: 'AWS/Lambda',
      metricName: 'Duration',
      statistic: 'Average',
      period: cdk.Duration.minutes(5),
      dimensionsMap: {
        FunctionName: `${projectConfig.projectName}-${projectConfig.environment}-patient-registration`,
      },
    });

    const lambdaInvocations = new cloudwatch.Metric({
      namespace: 'AWS/Lambda',
      metricName: 'Invocations',
      statistic: 'Sum',
      period: cdk.Duration.minutes(5),
      dimensionsMap: {
        FunctionName: `${projectConfig.projectName}-${projectConfig.environment}-patient-registration`,
      },
    });

    // API Gateway Metrics
    const apiRequests = new cloudwatch.Metric({
      namespace: 'AWS/ApiGateway',
      metricName: 'Count',
      statistic: 'Sum',
      period: cdk.Duration.minutes(5),
      dimensionsMap: {
        ApiName: `${projectConfig.projectName}-${projectConfig.environment}-api`,
      },
    });

    const apiLatency = new cloudwatch.Metric({
      namespace: 'AWS/ApiGateway',
      metricName: 'Latency',
      statistic: 'Average',
      period: cdk.Duration.minutes(5),
      dimensionsMap: {
        ApiName: `${projectConfig.projectName}-${projectConfig.environment}-api`,
      },
    });

    const apiErrors = new cloudwatch.Metric({
      namespace: 'AWS/ApiGateway',
      metricName: '4XXError',
      statistic: 'Sum',
      period: cdk.Duration.minutes(5),
      dimensionsMap: {
        ApiName: `${projectConfig.projectName}-${projectConfig.environment}-api`,
      },
    });

    // DynamoDB Metrics
    const dynamoReadCapacity = new cloudwatch.Metric({
      namespace: 'AWS/DynamoDB',
      metricName: 'ConsumedReadCapacityUnits',
      statistic: 'Sum',
      period: cdk.Duration.minutes(5),
      dimensionsMap: {
        TableName: `${projectConfig.projectName}-${projectConfig.environment}-patients`,
      },
    });

    const dynamoWriteCapacity = new cloudwatch.Metric({
      namespace: 'AWS/DynamoDB',
      metricName: 'ConsumedWriteCapacityUnits',
      statistic: 'Sum',
      period: cdk.Duration.minutes(5),
      dimensionsMap: {
        TableName: `${projectConfig.projectName}-${projectConfig.environment}-patients`,
      },
    });

    // S3 Metrics
    const s3BucketSize = new cloudwatch.Metric({
      namespace: 'AWS/S3',
      metricName: 'BucketSizeBytes',
      statistic: 'Average',
      period: cdk.Duration.hours(1),
      dimensionsMap: {
        BucketName: `${projectConfig.projectName}-${projectConfig.environment}-documents-${this.account}`,
        StorageType: 'StandardStorage',
      },
    });

    const s3NumberOfObjects = new cloudwatch.Metric({
      namespace: 'AWS/S3',
      metricName: 'NumberOfObjects',
      statistic: 'Average',
      period: cdk.Duration.hours(1),
      dimensionsMap: {
        BucketName: `${projectConfig.projectName}-${projectConfig.environment}-documents-${this.account}`,
        StorageType: 'AllStorageTypes',
      },
    });

    // Add widgets to dashboard
    this.dashboard.addWidgets(
      new cloudwatch.GraphWidget({
        title: 'Lambda Function Performance',
        left: [lambdaInvocations],
        right: [lambdaDuration],
        width: 12,
        height: 6,
      }),
      new cloudwatch.GraphWidget({
        title: 'Lambda Errors',
        left: [lambdaErrors],
        width: 12,
        height: 6,
      }),
      new cloudwatch.GraphWidget({
        title: 'API Gateway Performance',
        left: [apiRequests],
        right: [apiLatency],
        width: 12,
        height: 6,
      }),
      new cloudwatch.GraphWidget({
        title: 'API Gateway Errors',
        left: [apiErrors],
        width: 12,
        height: 6,
      }),
      new cloudwatch.GraphWidget({
        title: 'DynamoDB Capacity',
        left: [dynamoReadCapacity],
        right: [dynamoWriteCapacity],
        width: 12,
        height: 6,
      }),
      new cloudwatch.GraphWidget({
        title: 'S3 Storage',
        left: [s3BucketSize],
        right: [s3NumberOfObjects],
        width: 12,
        height: 6,
      })
    );

    // Alarms
    // Lambda Error Alarm
    const lambdaErrorAlarm = new cloudwatch.Alarm(this, 'SprsLambdaErrorAlarm', {
      alarmName: `${projectConfig.projectName}-${projectConfig.environment}-lambda-errors`,
      metric: lambdaErrors,
      threshold: 5,
      evaluationPeriods: 2,
      comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_THRESHOLD,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    });

    lambdaErrorAlarm.addAlarmAction(
      new cloudwatchActions.SnsAction(this.monitoringTopic)
    );

    // Lambda Duration Alarm
    const lambdaDurationAlarm = new cloudwatch.Alarm(this, 'SprsLambdaDurationAlarm', {
      alarmName: `${projectConfig.projectName}-${projectConfig.environment}-lambda-duration`,
      metric: lambdaDuration,
      threshold: 25000, // 25 seconds
      evaluationPeriods: 2,
      comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_THRESHOLD,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    });

    lambdaDurationAlarm.addAlarmAction(
      new cloudwatchActions.SnsAction(this.monitoringTopic)
    );

    // API Gateway Error Alarm
    const apiErrorAlarm = new cloudwatch.Alarm(this, 'SprsApiErrorAlarm', {
      alarmName: `${projectConfig.projectName}-${projectConfig.environment}-api-errors`,
      metric: apiErrors,
      threshold: 10,
      evaluationPeriods: 2,
      comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_THRESHOLD,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    });

    apiErrorAlarm.addAlarmAction(
      new cloudwatchActions.SnsAction(this.monitoringTopic)
    );

    // API Gateway Latency Alarm
    const apiLatencyAlarm = new cloudwatch.Alarm(this, 'SprsApiLatencyAlarm', {
      alarmName: `${projectConfig.projectName}-${projectConfig.environment}-api-latency`,
      metric: apiLatency,
      threshold: 5000, // 5 seconds
      evaluationPeriods: 2,
      comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_THRESHOLD,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    });

    apiLatencyAlarm.addAlarmAction(
      new cloudwatchActions.SnsAction(this.monitoringTopic)
    );

    // S3 Storage Alarm
    const s3StorageAlarm = new cloudwatch.Alarm(this, 'SprsS3StorageAlarm', {
      alarmName: `${projectConfig.projectName}-${projectConfig.environment}-s3-storage`,
      metric: s3BucketSize,
      threshold: 10737418240, // 10 GB
      evaluationPeriods: 2,
      comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_THRESHOLD,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    });

    s3StorageAlarm.addAlarmAction(
      new cloudwatchActions.SnsAction(this.monitoringTopic)
    );

    // Custom Metrics for Business KPIs
    const patientRegistrationMetric = new cloudwatch.Metric({
      namespace: 'SPRS/Custom',
      metricName: 'PatientRegistrations',
      statistic: 'Sum',
      period: cdk.Duration.hours(1),
      dimensionsMap: {
        Environment: projectConfig.environment,
      },
    });

    const documentProcessingMetric = new cloudwatch.Metric({
      namespace: 'SPRS/Custom',
      metricName: 'DocumentsProcessed',
      statistic: 'Sum',
      period: cdk.Duration.hours(1),
      dimensionsMap: {
        Environment: projectConfig.environment,
      },
    });

    const searchQueriesMetric = new cloudwatch.Metric({
      namespace: 'SPRS/Custom',
      metricName: 'SearchQueries',
      statistic: 'Sum',
      period: cdk.Duration.hours(1),
      dimensionsMap: {
        Environment: projectConfig.environment,
      },
    });

    // Add business metrics widget
    this.dashboard.addWidgets(
      new cloudwatch.GraphWidget({
        title: 'Business Metrics',
        left: [patientRegistrationMetric, documentProcessingMetric, searchQueriesMetric],
        width: 12,
        height: 6,
      })
    );

    // Log Insights Queries
    const logGroup = logs.LogGroup.fromLogGroupName(
      this,
      'SprsLogGroup',
      `/aws/lambda/${projectConfig.projectName}-${projectConfig.environment}`
    );

    // Outputs
    new cdk.CfnOutput(this, 'DashboardName', {
      value: this.dashboard.dashboardName,
      description: 'CloudWatch Dashboard Name',
      exportName: `${projectConfig.projectName}-${projectConfig.environment}-dashboard-name`,
    });

    new cdk.CfnOutput(this, 'DashboardUrl', {
      value: `https://${this.region}.console.aws.amazon.com/cloudwatch/home?region=${this.region}#dashboards:name=${this.dashboard.dashboardName}`,
      description: 'CloudWatch Dashboard URL',
      exportName: `${projectConfig.projectName}-${projectConfig.environment}-dashboard-url`,
    });

    new cdk.CfnOutput(this, 'MonitoringTopicArn', {
      value: this.monitoringTopic.topicArn,
      description: 'SNS Monitoring Topic ARN',
      exportName: `${projectConfig.projectName}-${projectConfig.environment}-monitoring-topic-arn`,
    });

    new cdk.CfnOutput(this, 'MonitoringTopicName', {
      value: this.monitoringTopic.topicName,
      description: 'SNS Monitoring Topic Name',
      exportName: `${projectConfig.projectName}-${projectConfig.environment}-monitoring-topic-name`,
    });
  }
}