import { Metric, MetricGroup } from "@/components/ui/metric";
import { SeverityBadge, severityColor, severityStyle, type Severity } from "@/components/ui/severity";
import { IssueSummary, SeverityDistribution } from "@/components/ui/issue-summary";
import { useState, useEffect } from 'react';
import {
    TrendingUp,
    Calendar,
    GitBranch,
    Activity,
    BarChart3,
    FileCode,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
} from 'recharts';
import { analysisService, AnalysisTrendData, BranchIssuesTrendPoint } from '@/api_service/analysis/analysisService';
import { format } from 'date-fns';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import PartialAnalysesSection from './PartialAnalysesSection';

// Cache for trend data to avoid repeated API calls
const trendDataCache = new Map<string, { data: AnalysisTrendData[] | BranchIssuesTrendPoint[]; timestamp: number }>();
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes cache TTL

export interface DetailedProjectStatsData {
    totalIssues: number;
    highIssues: number;
    mediumIssues: number;
    lowIssues: number;
    infoIssues: number;
    lastAnalysisDate?: string;
    trend?: 'up' | 'down' | 'stable';
    securityIssues: number;
    qualityIssues: number;
    performanceIssues: number;
    styleIssues: number;
    resolvedIssuesCount: number;
    openIssuesCount: number;
    ignoredIssuesCount: number;
    qualityScore?: string;
    averageResolutionTime?: number;
    issuesTrendData?: Array<{
        date: string;
        high: number;
        medium: number;
        low: number;
    }>;
    topFiles?: Array<{
        file: string;
        issues: number;
        severity: string;
    }>;
    recentAnalyses?: Array<{
        date: string;
        totalIssues: number;
        targetBranch: string;
        sourceBranch: string | null;
        status: string;
    }>;
}

interface DetailedProjectStatsProps {
    stats: DetailedProjectStatsData;
    workspaceSlug: string;
    projectNamespace: string;
    branchName?: string;
    onSeverityClick?: (severity: Severity) => void;
    onViewAllIssues?: () => void;
    onViewResolvedIssues?: () => void;
    onFileClick?: (filename: string) => void;
}

export default function DetailedProjectStats({
    stats,
    workspaceSlug,
    projectNamespace,
    branchName,
    onSeverityClick,
    onViewAllIssues,
    onViewResolvedIssues,
    onFileClick
}: DetailedProjectStatsProps) {
    const [selectedTab, setSelectedTab] = useState('overview');
    const [trendData, setTrendData] = useState<AnalysisTrendData[]>([]);
    const [issuesTrendData, setIssuesTrendData] = useState<BranchIssuesTrendPoint[]>([]);
    const [isLoadingTrend, setIsLoadingTrend] = useState(false);
    const [timeframe, setTimeframe] = useState<number>(30);
    const [chartType, setChartType] = useState<'resolved' | 'issues'>('resolved');

    useEffect(() => {
        const fetchTrendData = async () => {
            const cacheKey = `${chartType}-${workspaceSlug}-${projectNamespace}-${branchName || ''}-${timeframe}`;
            const cached = trendDataCache.get(cacheKey);

            // Return cached data if valid
            if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
                if (chartType === 'resolved') {
                    setTrendData(cached.data as AnalysisTrendData[]);
                } else {
                    setIssuesTrendData(cached.data as BranchIssuesTrendPoint[]);
                }
                return;
            }

            try {
                setIsLoadingTrend(true);
                if (chartType === 'resolved') {
                    const data = await analysisService.getAnalysisTrends(workspaceSlug, projectNamespace, timeframe, branchName);
                    setTrendData(data);
                    trendDataCache.set(cacheKey, { data, timestamp: Date.now() });
                } else {
                    if (branchName) {
                        const data = await analysisService.getBranchIssuesTrend(workspaceSlug, projectNamespace, branchName, undefined, timeframe);
                        setIssuesTrendData(data);
                        trendDataCache.set(cacheKey, { data, timestamp: Date.now() });
                    } else {
                        setIssuesTrendData([]);
                    }
                }
            } catch (error) {
                console.error('Failed to fetch trend data:', error);
            } finally {
                setIsLoadingTrend(false);
            }
        };

        fetchTrendData();
    }, [workspaceSlug, projectNamespace, branchName, timeframe, chartType]);

    const getStatusBadge = (status: string) => {
        switch (status) {
            case 'completed':
                return <Badge variant="default"
                    className="bg-green-100 text-green-800 hover:bg-green-100">Completed</Badge>;
            case 'failed':
                return <Badge variant="destructive">Failed</Badge>;
            case 'in_progress':
                return <Badge variant="secondary">In Progress</Badge>;
            default:
                return <Badge variant="outline">Unknown</Badge>;
        }
    };

    const totalIssuesByType = (stats.securityIssues || 0) + (stats.qualityIssues || 0) + (stats.performanceIssues || 0) + (stats.styleIssues || 0);
    const resolved = stats.resolvedIssuesCount || 0;
    const percentage = (count: number, total: number) => total > 0 ? (count / total) * 100 : 0;
    const resolutionRate = percentage(resolved, stats.totalIssues + resolved);
    const highRate = percentage(stats.highIssues, stats.totalIssues);
    const counts = { HIGH: stats.highIssues, MEDIUM: stats.mediumIssues, LOW: stats.lowIssues, INFO: stats.infoIssues };
    const issueTypes = [
        ['Security', stats.securityIssues || 0],
        ['Quality', stats.qualityIssues || 0],
        ['Performance', stats.performanceIssues || 0],
        ['Style', stats.styleIssues || 0],
    ] as const;
    const recentAnalyses = stats.recentAnalyses?.filter((analysis) => analysis.status !== 'partial') || [];

    return (
        <div className="space-y-6">
            <IssueSummary
                total={stats.totalIssues}
                counts={counts}
                resolved={resolved}
                onAll={onViewAllIssues}
                onSeverity={onSeverityClick}
                onResolved={onViewResolvedIssues}
            />

            <div className="grid gap-4 md:grid-cols-2">
                <Card>
                    <CardHeader>
                        <CardTitle>Open issues by severity</CardTitle>
                        <CardDescription className="truncate">
                            {branchName ? `Branch · ${branchName}` : 'All branches'}
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <SeverityDistribution counts={counts} />
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader>
                        <CardTitle>Issue types</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        {issueTypes.map(([label, count]) => (
                            <div key={label} className="flex items-center gap-3 text-sm">
                                <span className="w-24">{label}</span>
                                <Progress aria-label={label} value={percentage(count, totalIssuesByType)}
                                    className="h-2 flex-1" />
                                <span className="min-w-7 text-right font-semibold tabular-nums">{count}</span>
                            </div>
                        ))}
                    </CardContent>
                </Card>
            </div>

            {/* Detailed Tabs */}
            <Tabs value={selectedTab} onValueChange={setSelectedTab}>
                <TabsList>
                    <TabsTrigger value="overview">Overview</TabsTrigger>
                    <TabsTrigger value="history">History</TabsTrigger>
                    <TabsTrigger value="files">Top Files</TabsTrigger>
                </TabsList>

                <TabsContent value="overview" className="mt-4 space-y-4">
                    <MetricGroup className="grid-cols-2 md:grid-cols-4">
                        <Metric label="Resolution rate" value={`${Math.round(resolutionRate)}%`}>
                            <Progress aria-label="Resolution rate" value={resolutionRate} className="h-1.5 mt-3 [&>div]:bg-success" />
                        </Metric>
                        <Metric label="High severity" value={`${Math.round(highRate)}%`}>
                            <Progress aria-label="High severity" value={highRate} className="h-1.5 mt-3 [&>div]:bg-destructive" />
                        </Metric>
                        <Metric label="Quality score" value={stats.qualityScore || 'N/A'} />
                        <Metric label="Last scan" value={stats.lastAnalysisDate ? format(new Date(stats.lastAnalysisDate), 'MMM dd') : 'Never'}>
                            {stats.lastAnalysisDate && (
                                <span className="text-xs text-muted-foreground">{format(new Date(stats.lastAnalysisDate), 'HH:mm')}</span>
                            )}
                        </Metric>
                    </MetricGroup>

                    {/* Trend Chart */}
                    <Card className="overflow-hidden">
                        <CardHeader className="pb-4">
                            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                                <div>
                                    <CardTitle className="text-base flex items-center gap-2">
                                        <BarChart3 className="h-4 w-4" />
                                        Analysis Trend ({branchName || 'all branches'})
                                    </CardTitle>
                                    <CardDescription className="text-xs mt-1">
                                        {chartType === 'resolved'
                                            ? branchName
                                                ? 'Branch issue resolution rate over time'
                                                : 'Issue resolution rates from analyses'
                                            : branchName
                                                ? 'Open branch issues over time'
                                                : 'Issues found in analyses over time'}
                                    </CardDescription>
                                </div>
                                <div className="flex items-center gap-2">
                                    <Select value={chartType}
                                        onValueChange={(value: 'resolved' | 'issues') => setChartType(value)}>
                                        <SelectTrigger aria-label="Trend metric" className="w-[150px] h-9">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="resolved">Resolved Rate</SelectItem>
                                            <SelectItem value="issues">Total Issues</SelectItem>
                                        </SelectContent>
                                    </Select>
                                    <Select value={timeframe.toString()}
                                        onValueChange={(value) => setTimeframe(Number(value))}>
                                        <SelectTrigger aria-label="Trend timeframe" className="w-[150px] h-9">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="7">Last 7 days</SelectItem>
                                            <SelectItem value="30">Last 30 days</SelectItem>
                                            <SelectItem value="60">Last 60 days</SelectItem>
                                            <SelectItem value="90">Last 90 days</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>
                        </CardHeader>
                        <CardContent>
                            {isLoadingTrend ? (
                                <div className="h-[300px] flex items-center justify-center text-muted-foreground">
                                    <Activity className="h-8 w-8 animate-pulse" />
                                </div>
                            ) : chartType === 'resolved' && trendData.length === 0 ? (
                                <div
                                    className="h-[300px] flex flex-col items-center justify-center text-muted-foreground">
                                    <BarChart3 className="h-12 w-12 mb-2" />
                                    <p>No trend data available</p>
                                </div>
                            ) : chartType === 'issues' && issuesTrendData.length === 0 ? (
                                <div
                                    className="h-[300px] flex flex-col items-center justify-center text-muted-foreground">
                                    <BarChart3 className="h-12 w-12 mb-2" />
                                    <p>No issues trend data available</p>
                                </div>
                            ) : chartType === 'resolved' ? (
                                <ChartContainer
                                    config={{
                                        resolvedRate: {
                                            label: 'Resolved Rate',
                                            color: 'hsl(var(--accent))',
                                        },
                                    }}
                                    className="h-[350px]"
                                >
                                    <LineChart
                                        data={trendData}
                                        margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
                                    >
                                        <CartesianGrid
                                            strokeDasharray="3 3"
                                            className="stroke-muted/30"
                                            vertical={false}
                                        />
                                        <XAxis
                                            dataKey="date"
                                            tickFormatter={(value) => format(new Date(value), 'MM/dd')}
                                            className="text-xs"
                                            stroke="hsl(var(--muted-foreground))"
                                            tick={{ fill: 'hsl(var(--muted-foreground))' }}
                                            axisLine={{ stroke: 'hsl(var(--border))' }}
                                        />
                                        <YAxis
                                            className="text-xs"
                                            domain={[0, 1]}
                                            tickFormatter={(value) => `${(value * 100).toFixed(0)}%`}
                                            stroke="hsl(var(--muted-foreground))"
                                            tick={{ fill: 'hsl(var(--muted-foreground))' }}
                                            axisLine={{ stroke: 'hsl(var(--border))' }}
                                        />
                                        <ChartTooltip
                                            content={<ChartTooltipContent
                                                labelFormatter={(value) => format(new Date(value), 'MMM dd, yyyy HH:mm')}
                                                formatter={(value) => `${(Number(value) * 100).toFixed(1)}%`}
                                            />}
                                        />
                                        <Line
                                            type="monotone"
                                            dataKey="resolvedRate"
                                            stroke="var(--color-resolvedRate)"
                                            strokeWidth={3}
                                            dot={{
                                                r: 4,
                                                fill: 'var(--color-resolvedRate)',
                                                strokeWidth: 2,
                                                stroke: 'hsl(var(--background))'
                                            }}
                                            activeDot={{
                                                r: 6,
                                                fill: 'var(--color-resolvedRate)',
                                                stroke: 'hsl(var(--background))',
                                                strokeWidth: 2
                                            }}
                                            name="Resolved Rate"
                                        />
                                    </LineChart>
                                </ChartContainer>
                            ) : (
                                <ChartContainer
                                    config={{
                                        totalIssues: {
                                            label: 'Total Issues',
                                            color: 'hsl(var(--primary))',
                                        },
                                        highSeverityCount: {
                                            label: 'High Severity',
                                            color: severityStyle.HIGH.color,
                                        },
                                        mediumSeverityCount: {
                                            label: 'Medium Severity',
                                            color: severityStyle.MEDIUM.color,
                                        },
                                        lowSeverityCount: {
                                            label: 'Low Severity',
                                            color: severityStyle.LOW.color,
                                        },
                                    }}
                                    className="h-[350px]"
                                >
                                    <LineChart
                                        data={issuesTrendData}
                                        margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
                                    >
                                        <CartesianGrid
                                            strokeDasharray="3 3"
                                            className="stroke-muted/30"
                                            vertical={false}
                                        />
                                        <XAxis
                                            dataKey="date"
                                            tickFormatter={(value) => format(new Date(value), 'MM/dd')}
                                            className="text-xs"
                                            stroke="hsl(var(--muted-foreground))"
                                            tick={{ fill: 'hsl(var(--muted-foreground))' }}
                                            axisLine={{ stroke: 'hsl(var(--border))' }}
                                        />
                                        <YAxis
                                            className="text-xs"
                                            stroke="hsl(var(--muted-foreground))"
                                            tick={{ fill: 'hsl(var(--muted-foreground))' }}
                                            axisLine={{ stroke: 'hsl(var(--border))' }}
                                        />
                                        <ChartTooltip
                                            content={<ChartTooltipContent
                                                labelFormatter={(value) => format(new Date(value), 'MMM dd, yyyy HH:mm')}
                                            />}
                                        />
                                        <Line
                                            type="monotone"
                                            dataKey="totalIssues"
                                            stroke="var(--color-totalIssues)"
                                            strokeWidth={3}
                                            dot={{
                                                r: 4,
                                                fill: 'var(--color-totalIssues)',
                                                strokeWidth: 2,
                                                stroke: 'hsl(var(--background))'
                                            }}
                                            activeDot={{
                                                r: 6,
                                                fill: 'var(--color-totalIssues)',
                                                stroke: 'hsl(var(--background))',
                                                strokeWidth: 2
                                            }}
                                            name="Total Issues"
                                        />
                                        <Line
                                            type="monotone"
                                            dataKey="highSeverityCount"
                                            stroke="var(--color-highSeverityCount)"
                                            strokeWidth={2}
                                            dot={{
                                                r: 3,
                                                fill: 'var(--color-highSeverityCount)',
                                                strokeWidth: 2,
                                                stroke: 'hsl(var(--background))'
                                            }}
                                            name="High Severity"
                                        />
                                        <Line
                                            type="monotone"
                                            dataKey="mediumSeverityCount"
                                            stroke="var(--color-mediumSeverityCount)"
                                            strokeWidth={2}
                                            dot={{
                                                r: 3,
                                                fill: 'var(--color-mediumSeverityCount)',
                                                strokeWidth: 2,
                                                stroke: 'hsl(var(--background))'
                                            }}
                                            name="Medium Severity"
                                        />
                                        <Line
                                            type="monotone"
                                            dataKey="lowSeverityCount"
                                            stroke="var(--color-lowSeverityCount)"
                                            strokeWidth={2}
                                            dot={{
                                                r: 3,
                                                fill: 'var(--color-lowSeverityCount)',
                                                strokeWidth: 2,
                                                stroke: 'hsl(var(--background))'
                                            }}
                                            name="Low Severity"
                                        />
                                    </LineChart>
                                </ChartContainer>
                            )}

                            <div className="grid md:grid-cols-2 gap-4 mt-6">
                                <div className="flex items-center justify-between p-3 rounded-lg bg-muted/30 border border-border/50">
                                    <div className="flex items-center gap-2">
                                        <TrendingUp
                                            className={`h-4 w-4 ${stats.trend === 'up' ? 'text-destructive' :
                                                stats.trend === 'down' ? 'text-green-600' :
                                                    'text-muted-foreground'
                                                }`}
                                        />
                                        <span className="text-sm font-medium">Trend</span>
                                    </div>
                                    <span className="text-sm text-muted-foreground">
                                        {stats.trend === 'up' ? 'Issues increasing' :
                                            stats.trend === 'down' ? 'Issues decreasing' :
                                                'Issues stable'}
                                    </span>
                                </div>

                                <div className="flex items-center justify-between p-3 rounded-lg bg-muted/30 border border-border/50">
                                    <div className="flex items-center gap-2">
                                        <Calendar className="h-4 w-4 text-muted-foreground" />
                                        <span className="text-sm font-medium">Last Analysis</span>
                                    </div>
                                    <span className="text-sm text-muted-foreground">
                                        {stats.lastAnalysisDate ?
                                            new Date(stats.lastAnalysisDate).toLocaleDateString() :
                                            'No analysis yet'
                                        }
                                    </span>
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                </TabsContent>

                <TabsContent value="history" className="mt-4 space-y-4">
                    <Card className="overflow-hidden">
                        <CardHeader className="pb-4">
                            <CardTitle className="text-base">Analysis History</CardTitle>
                            <CardDescription className="text-xs">Recent analysis runs and their results</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="space-y-2">
                                {recentAnalyses.length > 0 ? (
                                    [...recentAnalyses]
                                        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
                                        .map((analysis, index) => (
                                            <div key={index}
                                                className="flex items-center justify-between p-3 rounded-lg border hover:bg-muted/30 transition-colors">
                                                <div className="flex items-center gap-3">
                                                    <div className="p-1.5 rounded-md bg-muted">
                                                        <GitBranch className="h-3.5 w-3.5 text-muted-foreground" />
                                                    </div>
                                                    <div>
                                                        <p className="text-sm font-medium">
                                                            {analysis.sourceBranch
                                                                ? `${analysis.sourceBranch} → ${analysis.targetBranch}`
                                                                : analysis.targetBranch
                                                            }
                                                        </p>
                                                        <p className="text-xs text-muted-foreground">
                                                            {new Date(analysis.date).toLocaleDateString()} • {analysis.totalIssues} issues
                                                        </p>
                                                    </div>
                                                </div>
                                                {getStatusBadge(analysis.status)}
                                            </div>
                                        ))
                                ) : (
                                    <div className="text-center py-8 text-muted-foreground">
                                        <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-muted mb-3">
                                            <Activity className="h-6 w-6" />
                                        </div>
                                        <p className="text-sm">No analysis history available</p>
                                    </div>
                                )}
                            </div>
                        </CardContent>
                    </Card>
                    <PartialAnalysesSection
                        key={`${workspaceSlug}/${projectNamespace}/${branchName || ''}`}
                        workspaceSlug={workspaceSlug}
                        projectNamespace={projectNamespace}
                        branchName={branchName}
                    />
                </TabsContent>

                <TabsContent value="files" className="mt-4">
                    <Card className="overflow-hidden">
                        <CardHeader className="pb-4">
                            <div className="flex items-center justify-between">
                                <div>
                                    <CardTitle className="text-base flex items-center gap-2">
                                        <FileCode className="h-4 w-4" />
                                        Files with Most Issues
                                    </CardTitle>
                                    <CardDescription className="text-xs">Top 10 files that need the most attention</CardDescription>
                                </div>
                                {stats.topFiles && stats.topFiles.length > 0 && (
                                    <Badge variant="secondary">
                                        {stats.topFiles.length} file{stats.topFiles.length !== 1 ? 's' : ''}
                                    </Badge>
                                )}
                            </div>
                        </CardHeader>
                        <CardContent>
                            <div className="space-y-2">
                                {stats.topFiles && stats.topFiles.length > 0 ? (
                                    stats.topFiles.map((fileData, index) => {
                                        // Calculate width for issues bar (relative to max issues in list)
                                        const maxIssues = Math.max(...stats.topFiles!.map(f => f.issues));
                                        const barWidth = maxIssues > 0 ? (fileData.issues / maxIssues) * 100 : 0;

                                        return (
                                            <div
                                                key={index}
                                                className={cn(
                                                    "relative flex items-center justify-between p-3 rounded-lg border overflow-hidden group",
                                                    onFileClick && "cursor-pointer hover:border-primary/30 transition-all"
                                                )}
                                                onClick={() => onFileClick?.(fileData.file)}
                                            >
                                                {/* Background bar showing relative issue count */}
                                                <div
                                                    className="absolute inset-y-0 left-0 opacity-10"
                                                    style={{ width: `${barWidth}%`, backgroundColor: severityColor(fileData.severity) }}
                                                />

                                                <div className="flex items-center gap-3 flex-1 min-w-0 relative z-10">
                                                    <div className="flex items-center justify-center w-6 h-6 rounded-md bg-muted text-xs font-medium shrink-0">
                                                        {index + 1}
                                                    </div>
                                                    <div className="flex-1 min-w-0">
                                                        <p className="font-mono text-sm truncate group-hover:text-primary transition-colors">{fileData.file}</p>
                                                        <p className="text-xs text-muted-foreground">{fileData.issues} issue{fileData.issues !== 1 ? 's' : ''}</p>
                                                    </div>
                                                </div>
                                                <span className="relative ml-2">
                                                    <SeverityBadge severity={fileData.severity} />
                                                </span>
                                            </div>
                                        );
                                    })
                                ) : (
                                    <div className="text-center py-8 text-muted-foreground">
                                        <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-muted mb-3">
                                            <FileCode className="h-6 w-6" />
                                        </div>
                                        <p className="text-sm">No file data available</p>
                                        <p className="text-xs mt-1">Files with issues will appear here after analysis</p>
                                    </div>
                                )}
                            </div>
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>
        </div>
    );
}
