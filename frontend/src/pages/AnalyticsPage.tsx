import React from 'react'
import { motion } from 'framer-motion'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  ChartBarIcon,
  ArrowTrendingUpIcon,
  DocumentTextIcon,
  MagnifyingGlassIcon,
} from '@heroicons/react/24/outline'

// Mock data for charts
const searchTrends = [
  { month: 'Jan', searches: 1200 },
  { month: 'Feb', searches: 1400 },
  { month: 'Mar', searches: 1100 },
  { month: 'Apr', searches: 1600 },
  { month: 'May', searches: 1800 },
  { month: 'Jun', searches: 2100 },
]

const topKeywords = [
  { keyword: 'machine learning', count: 245, trend: '+12%' },
  { keyword: 'artificial intelligence', count: 189, trend: '+8%' },
  { keyword: 'deep learning', count: 156, trend: '+15%' },
  { keyword: 'neural networks', count: 134, trend: '+5%' },
  { keyword: 'natural language processing', count: 98, trend: '+22%' },
]

const sourceDistribution = [
  { source: 'CORE', count: 1245, percentage: 65 },
  { source: 'PubMed', count: 678, percentage: 35 },
]

const recentSearches = [
  'quantum computing applications',
  'healthcare machine learning',
  'blockchain technology',
  'computer vision algorithms',
  'robotics automation',
]

export function AnalyticsPage() {
  return (
    <div className="space-y-8">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="text-center"
      >
        <h1 className="text-4xl font-bold gradient-text mb-4">
          Research Analytics
        </h1>
        <p className="text-lg text-gray-600 dark:text-gray-300 max-w-2xl mx-auto">
          Insights and trends from your research activities and paper discoveries.
        </p>
      </motion.div>

      {/* Key Metrics */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="grid grid-cols-1 md:grid-cols-4 gap-6"
      >
        <MetricCard
          title="Total Searches"
          value="2,847"
          change="+12%"
          icon={MagnifyingGlassIcon}
          color="blue"
        />
        <MetricCard
          title="Papers Found"
          value="15,234"
          change="+8%"
          icon={DocumentTextIcon}
          color="green"
        />
        <MetricCard
          title="AI Interactions"
          value="1,456"
          change="+25%"
          icon={ChartBarIcon}
          color="purple"
        />
        <MetricCard
          title="Success Rate"
          value="94.2%"
          change="+2%"
          icon={ArrowTrendingUpIcon}
          color="orange"
        />
      </motion.div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Search Trends */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
        >
          <Card>
            <CardHeader>
              <CardTitle>Search Trends</CardTitle>
              <CardDescription>Monthly search activity over time</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-64 flex items-end justify-between space-x-2">
                {searchTrends.map((data, index) => (
                  <div key={data.month} className="flex flex-col items-center flex-1">
                    <motion.div
                      initial={{ height: 0 }}
                      animate={{ height: `${(data.searches / 2100) * 100}%` }}
                      transition={{ delay: 0.6 + index * 0.1 }}
                      className="w-full bg-gradient-to-t from-blue-500 to-blue-300 rounded-t-md min-h-[20px]"
                    />
                    <span className="text-xs text-gray-600 dark:text-gray-300 mt-2">
                      {data.month}
                    </span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {/* Source Distribution */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.6 }}
        >
          <Card>
            <CardHeader>
              <CardTitle>Source Distribution</CardTitle>
              <CardDescription>Papers by data source</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {sourceDistribution.map((source, index) => (
                  <div key={source.source} className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <span className="font-medium">{source.source}</span>
                      <span className="text-gray-600 dark:text-gray-300">
                        {source.count} papers ({source.percentage}%)
                      </span>
                    </div>
                    <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${source.percentage}%` }}
                        transition={{ delay: 0.8 + index * 0.2 }}
                        className={`h-2 rounded-full ${
                          source.source === 'CORE' 
                            ? 'bg-gradient-to-r from-blue-500 to-blue-400'
                            : 'bg-gradient-to-r from-green-500 to-green-400'
                        }`}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>

      {/* Additional Analytics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Top Keywords */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.8 }}
        >
          <Card>
            <CardHeader>
              <CardTitle>Popular Keywords</CardTitle>
              <CardDescription>Most searched terms this month</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {topKeywords.map((keyword, index) => (
                  <motion.div
                    key={keyword.keyword}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 1.0 + index * 0.1 }}
                    className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-800/50 rounded-lg"
                  >
                    <div>
                      <div className="font-medium text-gray-900 dark:text-gray-100">
                        {keyword.keyword}
                      </div>
                      <div className="text-sm text-gray-600 dark:text-gray-300">
                        {keyword.count} searches
                      </div>
                    </div>
                    <div className="text-sm font-medium text-green-600 dark:text-green-400">
                      {keyword.trend}
                    </div>
                  </motion.div>
                ))}
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {/* Recent Activity */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 1.0 }}
        >
          <Card>
            <CardHeader>
              <CardTitle>Recent Searches</CardTitle>
              <CardDescription>Your latest research queries</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {recentSearches.map((search, index) => (
                  <motion.div
                    key={search}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 1.2 + index * 0.1 }}
                    className="flex items-center space-x-3 p-3 bg-gray-50 dark:bg-gray-800/50 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer"
                  >
                    <MagnifyingGlassIcon className="w-4 h-4 text-gray-400" />
                    <span className="text-gray-900 dark:text-gray-100">{search}</span>
                  </motion.div>
                ))}
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </div>
  )
}

interface MetricCardProps {
  title: string
  value: string
  change: string
  icon: React.ComponentType<{ className?: string }>
  color: 'blue' | 'green' | 'purple' | 'orange'
}

function MetricCard({ title, value, change, icon: Icon, color }: MetricCardProps) {
  const colorClasses = {
    blue: 'from-blue-500 to-blue-400',
    green: 'from-green-500 to-green-400',
    purple: 'from-purple-500 to-purple-400',
    orange: 'from-orange-500 to-orange-400',
  }

  return (
    <Card className="hover-lift">
      <CardContent className="p-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-gray-600 dark:text-gray-300">
              {title}
            </p>
            <p className="text-3xl font-bold text-gray-900 dark:text-gray-100">
              {value}
            </p>
            <p className="text-sm text-green-600 dark:text-green-400 font-medium">
              {change} from last month
            </p>
          </div>
          <div className={`w-12 h-12 rounded-lg bg-gradient-to-r ${colorClasses[color]} flex items-center justify-center`}>
            <Icon className="w-6 h-6 text-white" />
          </div>
        </div>
      </CardContent>
    </Card>
  )
}