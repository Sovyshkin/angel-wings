<template>
  <section class="blog-stats" aria-label="Статистика блога">
    <div class="stats-header">
      <div>
        <h2>Статистика блога</h2>
        <p v-if="report">{{ date(report.period.start) }} — {{ date(report.period.end) }} · МСК</p>
      </div>
      <label>Период
        <select v-model.number="days" class="input">
          <option :value="7">7 дней</option>
          <option :value="30">30 дней</option>
          <option :value="90">90 дней</option>
        </select>
      </label>
    </div>

    <p v-if="loading" role="status">Загружаем статистику…</p>
    <div v-else-if="error" class="stats-panel">
      <p role="alert">{{ error }}</p>
      <button class="btn btn-secondary" @click="load">Повторить</button>
    </div>
    <template v-else-if="report">
      <div v-if="!report.current.sessions" class="stats-panel">
        <h3>{{ report.recordedSince ? 'За период нет посещений' : 'Данных пока нет' }}</h3>
        <p>Посещения появятся после открытия блога читателями, которые разрешили аналитику.</p>
      </div>
      <div class="stats-kpis">
        <article v-for="metric in metrics" :key="metric.key" class="stats-panel">
          <h3>{{ metric.label }}</h3>
          <strong>{{ metric.format(report.current[metric.key]) }}</strong>
          <small :class="deltaClass(metric.key)">{{ change(metric.key) }}</small>
        </article>
      </div>
      <p class="stats-caption">Сравнение с {{ date(report.period.previousStart) }} — {{ date(report.period.previousEnd) }}.</p>

      <div class="stats-grid">
        <section class="stats-panel">
          <div class="stats-header">
            <h3>Динамика по дням</h3>
            <select v-model="series" class="input chart-select" aria-label="Показатель графика">
              <option value="views">Просмотры статей</option>
              <option value="readers">Уникальные читатели</option>
              <option value="sessions" :disabled="!dailySessionsAvailable">Посещения блога</option>
              <option value="averageMs" :disabled="!dailyTimeAvailable">Среднее время чтения</option>
            </select>
          </div>
          <div v-if="chartPoints.length">
            <p v-if="series === 'averageMs'" class="chart-legend">
              <span><i></i>Время на статье</span><span><i></i>Активное чтение</span>
            </p>
            <div class="chart-body" :key="series + report.period.start">
              <div class="chart-scale" aria-hidden="true">
                <span v-for="tick in chartTicks" :key="tick">{{ series === 'averageMs' ? duration(tick * 1000) : number(tick) }}</span>
              </div>
              <div class="chart-plot">
                <div class="stats-chart">
                  <button v-for="point in report.daily" :key="point.date" type="button" class="stats-bar"
                    :class="{ selected: focusedDay?.date === point.date, untracked: chartValue(point) == null, zero: chartValue(point) === 0 }"
                    :aria-label="dayLabel(point)" :title="dayLabel(point)"
                    @mouseenter="selectedDay = point" @focus="selectedDay = point" @click="selectedDay = point">
                    <span :style="{ '--size': barSize(chartValue(point)) }"></span>
                    <span v-if="series === 'averageMs' && point.averageActiveMs != null" class="bar-active"
                      :style="{ '--size': barSize(point.averageActiveMs / 1000) }"></span>
                  </button>
                </div>
                <div class="chart-dates"><span>{{ date(report.period.start, false) }}</span><span>{{ date(report.period.end, false) }}</span></div>
              </div>
            </div>
            <p v-if="focusedDay" class="stats-caption">{{ dayLabel(focusedDay) }}</p>
          </div>
          <p v-else class="chart-empty">{{ series === 'averageMs' ? 'За период ещё нет замеров времени чтения.' : 'За период ещё нет данных для графика.' }}</p>
        </section>

        <section class="stats-panel">
          <h3>Глубина прокрутки</h3>
          <p v-if="!report.current.views" class="chart-empty">Появится после первых просмотров статей.</p>
          <template v-else>
            <p class="stats-caption">Доля просмотров, достигших указанной части статьи.</p>
            <div v-for="(count, i) in report.depth" :key="i" class="stats-depth">
              <span>{{ (i + 1) * 25 }}%</span>
              <div class="chart-track" role="meter" :aria-label="'Достигли ' + (i + 1) * 25 + '% статьи'"
                :aria-valuenow="count" :aria-valuemax="report.current.views" :aria-valuetext="ratio(count, report.current.views)">
                <span :style="{ '--size': count / report.current.views * 100 + '%' }"></span>
              </div>
              <strong>{{ ratio(count, report.current.views) }}</strong>
            </div>
          </template>
        </section>
      </div>

      <div class="stats-grid stats-rankings">
        <section v-for="ranking in rankings" :key="ranking.title" class="stats-panel">
          <h3>{{ ranking.title }}</h3>
          <p v-if="!ranking.items.length" class="chart-empty">За этот период данных пока нет.</p>
          <template v-else>
            <ol class="chart-ranking">
              <li v-for="item in ranking.items" :key="item.id">
                <div><span>{{ item.label }}</span><strong>{{ number(item.views) }}</strong></div>
                <div class="chart-track" aria-hidden="true"><span :style="{ '--size': (item.views / ranking.items[0].views * 100) + '%' }"></span></div>
              </li>
            </ol>
            <p class="stats-caption">{{ ranking.note }}</p>
          </template>
        </section>
      </div>

      <section v-if="report.articles.length" class="stats-panel stats-articles">
        <div class="stats-header">
          <div><h3>Статьи</h3><p class="stats-caption">По количеству просмотров за период</p></div>
          <input v-model.trim="search" class="input" type="search" placeholder="Поиск по названию" aria-label="Поиск по статьям">
        </div>
        <p v-if="!articles.length">Статьи не найдены.</p>
        <div v-else class="stats-table" tabindex="0" role="region" aria-label="Показатели по статьям">
          <table>
            <thead><tr>
              <th scope="col">Статья</th><th scope="col">Просмотры</th><th scope="col">Читатели</th><th scope="col">Повторы</th>
              <th scope="col">Время</th><th scope="col">Активное</th><th v-for="level in levels" :key="level" scope="col">{{ level }}%</th>
            </tr></thead>
            <tbody><tr v-for="article in articles" :key="article.id">
              <th scope="row">
                <router-link v-if="article.slug" :to="'/blog/' + article.id + '/edit'">{{ article.title || 'Без названия' }}</router-link>
                <span v-else>Удалённая статья №{{ article.id }}</span>
                <small v-if="article.categories.length">{{ article.categories.join(' · ') }}</small>
              </th>
              <td>{{ number(article.views) }}</td><td>{{ number(article.readers) }}</td><td>{{ number(article.repeats) }}</td>
              <td>{{ duration(article.averageMs) }}</td><td>{{ duration(article.averageActiveMs) }}</td>
              <td v-for="level in levels" :key="level">{{ ratio(article['depth' + level], article.views) }}</td>
            </tr></tbody>
          </table>
        </div>
      </section>
      <details class="stats-panel stats-method">
        <summary>Как считаются показатели</summary>
        <p v-if="report.recordedSince">Первые данные собраны {{ date(report.recordedSince) }}.</p>
        <p>Читатель определяется по браузеру. Новый впервые учтён в выбранном периоде. Вернувшийся уже посещал блог до начала периода. Посещение объединяет открытия блога и статей с перерывами до 30 минут. Повтором считается каждое следующее открытие той же статьи тем же читателем в периоде.</p>
        <p>Время считается по открытой вкладке, активное время — в течение 30 секунд после прокрутки или другого действия. Средние значения рассчитаны по просмотрам, для которых получено измерение времени.</p>
      </details>
    </template>
  </section>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import axios from 'axios'

const days = ref(30)
const report = ref(null)
const loading = ref(false)
const error = ref('')
const search = ref('')
const selectedDay = ref(null)
const series = ref('views')
let controller
const levels = [25, 50, 75, 100]
const number = value => new Intl.NumberFormat('ru-RU').format(value)
const date = (value, year = true) => new Date(value + 'T12:00:00Z').toLocaleDateString('ru-RU', {
  timeZone: 'UTC', day: 'numeric', month: 'short', ...(year && { year: 'numeric' })
})
const ratio = (count, total) => total ? number(Math.round(count / total * 100)) + '%' : '—'
function duration(value) {
  if (value == null) return '—'
  const seconds = Math.round(value / 1000)
  return seconds < 60 ? seconds + ' с' : Math.floor(seconds / 60) + ' мин ' + seconds % 60 + ' с'
}
const metrics = [
  { key: 'views', label: 'Просмотры статей', format: number },
  { key: 'readers', label: 'Уникальные читатели', format: number },
  { key: 'sessions', label: 'Посещения блога', format: number },
  { key: 'newReaders', label: 'Новые читатели', format: number },
  { key: 'returningReaders', label: 'Вернувшиеся читатели', format: number },
  { key: 'repeats', label: 'Повторные просмотры', format: number },
  { key: 'averageMs', label: 'Среднее время на статье', format: duration },
  { key: 'averageActiveMs', label: 'Активное чтение', format: duration }
]
function change(key) {
  const { current, previous, period, recordedSince } = report.value
  if (!recordedSince || recordedSince > period.previousEnd) return 'Нет данных за прошлый период'
  if (recordedSince > period.previousStart) return 'Прошлый период неполный'
  if (previous[key] == null || current[key] == null) return 'Недостаточно замеров'
  if (!previous[key]) return current[key] ? 'В прошлом периоде — 0' : 'Без изменений'
  const delta = Math.round((current[key] / previous[key] - 1) * 100)
  return delta ? (delta > 0 ? '+' : '−') + number(Math.abs(delta)) + '% к прошлому периоду' : 'Без изменений'
}
function deltaClass(key) {
  if (change(key).startsWith('+')) return 'up'
  if (change(key).startsWith('−')) return 'down'
  return ''
}
const dailySessionsAvailable = computed(() => report.value?.daily.some(point => 'sessions' in point))
const dailyTimeAvailable = computed(() => report.value?.daily.some(point => 'averageMs' in point))
function chartValue(point) {
  if (!report.value?.recordedSince || point.date < report.value.recordedSince) return null
  const value = point[series.value]
  return value == null ? null : series.value === 'averageMs' ? value / 1000 : value
}
const chartPoints = computed(() => report.value?.daily.filter(point => chartValue(point) != null) ?? [])
const focusedDay = computed(() => selectedDay.value ?? chartPoints.value.at(-1))
const chartStep = computed(() => {
  const max = Math.max(0, ...chartPoints.value.map(chartValue))
  const rough = Math.max(1, max / 4)
  const scale = 10 ** Math.floor(Math.log10(rough))
  return ([1, 2, 5, 10].find(step => step * scale >= rough) ?? 10) * scale
})
const chartTicks = computed(() => [4, 3, 2, 1, 0].map(tick => tick * chartStep.value))
const barSize = value => ((value ?? 0) / (chartStep.value * 4) * 100) + '%'
const rankings = computed(() => [
  {
    title: 'Популярные статьи', note: 'Первые 5 статей по просмотрам.',
    items: report.value.articles.filter(article => article.views > 0).slice(0, 5)
      .map(article => ({ ...article, label: article.title || 'Статья №' + article.id }))
  },
  {
    title: 'Популярные категории', note: 'Просмотр учитывается в каждой категории статьи.',
    items: report.value.categories.slice(0, 5).map(category => ({ ...category, label: category.name }))
  }
])
const articles = computed(() => report.value.articles.filter(article => (article.title || '').toLocaleLowerCase('ru').includes(search.value.toLocaleLowerCase('ru'))))
function dayLabel(point) {
  const label = date(point.date, false)
  if (point.date < report.value.recordedSince) return label + ' · Сбор ещё не начался'
  if (series.value === 'averageMs') {
    return point.averageMs == null ? label + ' · Нет замеров' :
      label + ' · Среднее время ' + duration(point.averageMs) + ' · Активное ' + duration(point.averageActiveMs)
  }
  const metric = metrics.find(item => item.key === series.value)
  return label + ' · ' + metric.label + ' ' + number(point[series.value])
}
watch(series, () => { selectedDay.value = null })
async function load() {
  controller?.abort()
  const request = new AbortController()
  controller = request
  loading.value = true
  error.value = ''
  report.value = null
  selectedDay.value = null
  try {
    const { data } = await axios.get('/api/blog/admin/statistics', { params: { days: days.value }, signal: request.signal })
    if (!request.signal.aborted) {
      report.value = data
      if ((series.value === 'sessions' && !dailySessionsAvailable.value) ||
          (series.value === 'averageMs' && !dailyTimeAvailable.value)) series.value = 'views'
    }
  } catch {
    if (!request.signal.aborted) error.value = 'Не удалось загрузить статистику блога.'
  } finally {
    if (!request.signal.aborted) loading.value = false
  }
}
watch(days, load, { immediate: true })
onBeforeUnmount(() => controller?.abort())
</script>

<style scoped>
.blog-stats { display: grid; gap: 18px; min-width: 0; }
.stats-header { display: flex; justify-content: space-between; align-items: end; gap: 14px; flex-wrap: wrap; }
.stats-header label { display: flex; align-items: center; gap: 10px; }
.stats-header input { width: min(100%, 240px); flex: 0 1 240px; }
.stats-header h2, .stats-panel h3 { margin: 0; }
.stats-header p, .stats-panel p { margin: 6px 0 0; color: var(--text-secondary); }
.stats-kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
.stats-panel { min-width: 0; padding: 18px; border: 1px solid var(--border); border-radius: 14px; background: var(--bg-card); }
.stats-panel h3 { font-size: 15px; }
.stats-kpis h3 { min-height: 2.8em; color: var(--text-secondary); font-size: 13px; font-weight: 600; }
.stats-kpis strong { display: block; margin: 5px 0; font-size: clamp(20px, 3vw, 29px); font-variant-numeric: tabular-nums; }
.stats-kpis small, .stats-caption { font-size: 12px; color: var(--text-secondary); }
.stats-kpis .up { color: var(--success); }
.stats-kpis .down { color: var(--danger); }
.stats-grid { display: grid; grid-template-columns: minmax(0, 2fr) minmax(225px, 1fr); gap: 14px; }
.chart-select { width: auto; max-width: 100%; }
.chart-body { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 10px; margin-top: 20px; }
.chart-scale { display: flex; flex-direction: column; justify-content: space-between; height: 153px; font-size: 11px; color: var(--text-secondary); }
.stats-chart { display: flex; align-items: stretch; height: 144px; gap: 2px; margin: 6px 0; border-bottom: 1px solid var(--border); background: repeating-linear-gradient(to top, transparent 0 calc(25% - 1px), var(--border) calc(25% - 1px) 25%); }
.stats-bar { position: relative; flex: 1 1 0; min-width: 0; border: 0; padding: 0; background: transparent; cursor: pointer; }
.stats-bar span { position: absolute; inset: auto 0 0; height: var(--size); border-radius: 3px 3px 0 0; background: var(--accent); opacity: .67; transform-origin: bottom; animation: chart-rise .45s cubic-bezier(.2,.8,.2,1) both; }
.stats-bar .bar-active { background: var(--text-primary); opacity: .8; }
.stats-bar.untracked span { visibility: hidden; }
.stats-bar.zero span { height: 2px; opacity: .4; }
.stats-bar:hover, .stats-bar.selected, .stats-bar:focus-visible { background: color-mix(in srgb, var(--accent) 10%, transparent); }
.stats-bar:hover span, .stats-bar.selected span, .stats-bar:focus-visible span { opacity: 1; }
.chart-legend { display: flex; flex-wrap: wrap; gap: 14px; font-size: 12px; }
.chart-legend span { display: inline-flex; gap: 6px; align-items: center; }
.chart-legend i { width: 9px; height: 9px; border-radius: 2px; background: var(--accent); }
.chart-legend span + span i { background: var(--text-primary); }
.chart-dates { display: flex; justify-content: space-between; font-size: 12px; color: var(--text-secondary); }
.stats-panel .chart-empty { display: grid; min-height: 100px; place-content: center; padding: 10px; text-align: center; margin-top: 14px; border: 1px dashed var(--border); border-radius: 9px; font-size: 13px; }
.stats-depth { display: grid; grid-template-columns: 35px minmax(0, 1fr) 42px; align-items: center; gap: 10px; margin-top: 12px; font-size: 13px; }
.stats-depth strong { text-align: right; }
.chart-track { height: 7px; border-radius: 8px; overflow: hidden; background: color-mix(in srgb, var(--accent) 12%, transparent); }
.chart-track span { display: block; width: var(--size); height: 100%; border-radius: inherit; background: var(--accent); transform-origin: left center; animation: chart-fill .48s cubic-bezier(.2,.8,.2,1) both; }
.stats-rankings { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.chart-ranking { list-style: none; padding: 0; margin: 14px 0; display: grid; gap: 12px; }
.chart-ranking li > div:first-child { display: flex; justify-content: space-between; gap: 12px; margin-bottom: 5px; font-size: 13px; }
.chart-ranking li span { overflow-wrap: anywhere; }
.chart-ranking strong { font-variant-numeric: tabular-nums; }
@keyframes chart-rise { from { transform: scaleY(0); } to { transform: scaleY(1); } }
@keyframes chart-fill { from { transform: scaleX(0); } to { transform: scaleX(1); } }
@media (prefers-reduced-motion: reduce) { .stats-bar span, .chart-track span { animation: none; } }
.stats-table { margin-top: 12px; overflow-x: auto; }
table { width: 100%; border-collapse: collapse; font-size: 13px; font-variant-numeric: tabular-nums; }
th, td { padding: 10px; border-bottom: 1px solid var(--border); text-align: right; white-space: nowrap; }
th:first-child { text-align: left; min-width: 210px; white-space: normal; }
thead th { color: var(--text-secondary); font-weight: 600; }
tbody th a { text-decoration: underline; text-underline-offset: 3px; }
tbody th small { display: block; margin-top: 4px; color: var(--text-secondary); font-weight: 400; }
.stats-method summary { cursor: pointer; font-weight: 600; }
.stats-method p { font-size: 13px; max-width: 85ch; }
@media (max-width: 720px) {
  .stats-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .stats-grid { grid-template-columns: minmax(0, 1fr); }
  .stats-panel { padding: 14px; }
}
</style>
