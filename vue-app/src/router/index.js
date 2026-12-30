import { createRouter, createWebHistory } from 'vue-router'
import Home from '../views/Home.vue'
import { useAuthStore } from '../store/auth'
import axios from 'axios'

const Catalog = () => import('../views/Catalog.vue')
const Cart = () => import('../views/Cart.vue')
const AssistantCart = () => import('../views/AssistantCart.vue')
const ProductDetail = () => import('../views/ProductDetail.vue')
const Auth = () => import('../views/Auth.vue')
const Profile = () => import('../views/Profile.vue')
const Contact = () => import('../views/Contact.vue')
const AboutCompany = () => import('../views/AboutCompany.vue')
const DeliveryPayment = () => import('../views/DeliveryPayment.vue')
const Guarantees = () => import('../views/Guarantees.vue')
const Faq = () => import('../views/Faq.vue')
const Requisites = () => import('../views/Requisites.vue')
const OrderSuccess = () => import('../views/OrderSuccess.vue')
const OrderFail = () => import('../views/OrderFail.vue')
const Partnership = () => import('../views/Partnership.vue')
const PartnerCabinet = () => import('../views/PartnerCabinet.vue')
const Dealers = () => import('../views/Dealers.vue')
const Blog = () => import('../views/Blog.vue')
const BlogArticle = () => import('../views/BlogArticle.vue')

const routes = [
  { path: '/', name: 'Home', component: Home },
  { path: '/catalog', name: 'Catalog', component: Catalog },
  { path: '/cart', name: 'Cart', component: Cart },
  { path: '/cart/assistant', name: 'AssistantCart', component: AssistantCart },
  { path: '/cart/pickup-points', name: 'CheckoutPickupPoints', component: Cart },
  { path: '/product/:id', name: 'ProductDetail', component: ProductDetail },
  { path: '/auth', name: 'Auth', component: Auth },
  { path: '/forgot-password', redirect: '/auth' },
  { path: '/reset-password', redirect: '/auth' },
  { path: '/profile', name: 'Profile', component: Profile, meta: { requiresAuth: true } },
  { path: '/contact', name: 'Contact', component: Contact },
  { path: '/about', name: 'AboutCompany', component: AboutCompany },
  { path: '/delivery-payment', name: 'DeliveryPayment', component: DeliveryPayment },
  { path: '/guarantees', name: 'Guarantees', component: Guarantees },
  { path: '/faq', name: 'Faq', component: Faq },
  { path: '/requisites', name: 'Requisites', component: Requisites },
  { path: '/partnership', name: 'Partnership', component: Partnership },
  { path: '/dealers', name: 'Dealers', component: Dealers },
  { path: '/blog', name: 'Blog', component: Blog },
  { path: '/blog/:slug', name: 'BlogArticle', component: BlogArticle },
  { path: '/order-success', name: 'OrderSuccess', component: OrderSuccess },
  { path: '/order-failed', name: 'OrderFail', component: OrderFail },
  { path: '/partner', name: 'PartnerCabinet', component: PartnerCabinet, meta: { requiresAuth: true, requiresPartner: true } },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(to, from, savedPosition) {
    if (to.hash) {
      return {
        el: to.hash,
        top: 112,
        behavior: 'smooth'
      }
    }
    if (to.path === '/cart' && from.path === '/cart') return false
    if (!from.name) return false
    if (savedPosition) return savedPosition
    return { top: 0 }
  }
})

router.beforeEach(async (to, from, next) => {
  const authStore = useAuthStore()
  
  if (to.meta.requiresAuth && !authStore.isAuthenticated) {
    return next('/auth')
  }

  if (!to.meta.requiresPartner) {
    return next()
  }

  if (authStore.user?.role === 'ADMIN') {
    return next()
  }

  try {
    await axios.get('/api/partner/cabinet/stats')
    return next()
  } catch (error) {
    if (error?.response?.status === 401) {
      authStore.logout()
      return next('/auth')
    }
    return next('/profile')
  }
})

router.afterEach((to, from, failure) => {
  if (failure || !from.name || to.name === 'AssistantCart' || typeof window === 'undefined') return

  const pageUrl = window.location.href
  const pagePath = to.fullPath

  window.dataLayer = window.dataLayer || []
  window.dataLayer.push({
    event: 'virtual_page_view',
    page_path: pagePath,
    page_location: pageUrl,
    page_title: document.title
  })

  if (typeof window.ym === 'function') {
    window.ym(110967998, 'hit', pageUrl, {
      title: document.title,
      referer: from.name === 'AssistantCart' ? from.path : from.fullPath
    })
  }
})

export default router
