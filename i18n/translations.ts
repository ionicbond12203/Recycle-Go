export type Language = 'en' | 'zh' | 'ms';

export const translations = {
    en: {
        home: {
            welcome: "Welcome",
            points: "POINTS",
            savedCO2: "SAVED CO2",
            recycled: "RECYCLED",
            recentActivity: "Recent Activity",
            dailyTip: "Daily Eco-Tip",
            noActivity: "No recent recycling activity",
            kgRecycled: "kg Recycled",
            viewDetails: "View Details",
            itemsRecycled: "Items Recycled",
            close: "Close",
            goodMorning: "Good morning,",
            goodAfternoon: "Good afternoon,",
            environmentalImpact: "ENVIRONMENTAL IMPACT",
            thisMonth: "This Month",
            recycleNow: "Recycle Now",
            recycleGuideDesc: "Check accepted materials before sending a pickup request.",
            viewAll: "View All",
            noProcessingActivity: "No recent processing activity.",
            startFirstScan: "Start Your First Scan",
            startFirstScanDesc: "Scan your recyclable items to track your impact",
            cantScan: "Can't scan? Add manually",
            addManualItem: "Add Item Manually",
            manualAdd: "Manual add",
            locationReady: "Location ready",
            locationPending: "Location pending",
            lifetimeContribution: "LIFETIME CONTRIBUTION",
            kgRecycledLabel: "KG RECYCLED",
            readyAnotherPickup: "Ready for another pickup?",
            readyAnotherPickupDesc: "Scan or add recyclable items, then request a collector.",
            recycledActivityTitle: "{weight}kg Recycled",
            pointsEarnedShort: "+{points} pts",
            noPickupsYet: "No pickups yet",
            noPickupsDesc: "Your completed collections will appear here after a collector verifies the weight.",
            defaultDailyTip: "Rinsing plastic containers before recycling prevents contamination and helps save energy in the processing cycle.",
            ecoExplanation: "Prioritises a stop order with less combined distance, uphill climbing and travel time. The energy score is a relative estimate, not measured fuel or emissions."
        },
        profile: {
            title: "My Profile",
            level: {
                novice: "Eco Novice",
                warrior: "Eco Warrior",
                master: "Earth Guardian",
                legend: "Sustainability Legend"
            },
            nextLevel: "{points} pts to next level",
            settings: "Settings",
            darkMode: "Dark Mode",
            language: "Language",
            support: "Help & Support",
            replayOnboarding: "Replay onboarding",
            logout: "Log Out",
            viewHistory: "Transaction History",
            developer: "Developer",
            github: "GitHub",
            email: "Email"
        },
        tips: {
            didYouKnow: "Did You Know?",
            tip1: "Recycling one aluminum can saves enough energy to run a TV for 3 hours!",
            tip2: "Glass is 100% recyclable and can be recycled endlessly without loss in quality.",
            tip3: "Rinsing your recyclables prevents contamination and ensures they get recycled.",
        },
        materials: {
            plastic: "Plastic",
            glass: "Glass",
            aluminium: "Aluminium",
            paper: "Paper"
        },
        status: {
            pending: "PENDING",
            confirmed: "CONFIRMED"
        },
        actions: {
            accept: "Accept",
            decline: "Reject",
            submitRequest: "Submit Request",
            recyclingGuide: "Recycling Guide",
            gotIt: "Got it!",
            doRecycle: "DO Recycle",
            dontRecycle: "DON'T Recycle",
            addToCart: "Add to cart",
            addMoreItems: "+ Add more items",
            reviewAddress: "Review Address",
            shareLocation: "Share Location",
            confirmCollection: "Confirm Collection",
            grantPermission: "Grant Permission",
            openSettings: "Open Settings",
            signInGoogle: "Sign in with Google",
            skip: "Skip",
            next: "Next",
            start: "Start",
            viewCart: "View your cart",
            confirmCollectPoints: "Confirm & Collect Points",
            incorrectWeight: "Incorrect Weight?",
            requestSent: "Request Sent!",
            waitingForCollector: "Waiting for a collector to accept...",
            collectionVerified: "Collection Verified!",
            youEarnedPoints: "You earned {points} points for recycling {weight}kg!",
            error: "Error",
            success: "Great Move!",
            verifyCollection: "Verify Collection"
        },
        messages: {
            collectorWeighed: "The collector has weighed your items:",
            waitingForVerification: "Please wait for the collector to verify the weight.",
            locationNotFound: "Location not found",
            waitLocation: "Please wait for your location to be detected.",
            analysisFailed: "Analysis failed",
            failAnalyze: "Failed to analyze image.",
            failConfirm: "Failed to confirm collection. Please try again.",
            scrollTip: "Scroll down on Home to see Recent Activity."
        },
        scanner: {
            instruction: "Scan recycle items",
            permissionRequired: "Camera permission is required to scan items.",
            aiRecyclingScanner: "AI recycling scanner",
            chooseFromGallery: "Choose from gallery",
            galleryHint: "Use gallery if the camera is unavailable",
            gallery: "Gallery"
        },
        result: {
            savedCO2: "SAVED CO₂",
            material: "MATERIAL",
            points: "POINTS"
        },
        cart: {
            title: "My Cart",
            emptyTitle: "Your cart is empty",
            emptyDesc: "Scan an item or add it manually before requesting a pickup.",
            startScanning: "Start scanning",
            pickupBasket: "PICKUP BASKET",
            readyCollection: "Ready for collection",
            pickupReady: "Pickup ready",
            items: "Items",
            estimatedPoints: "Est. points",
            co2Saved: "CO2 saved",
            pointsEach: "{material} - {points} pts each",
            trackActiveRequest: "Track Active Request",
            addItemsFirst: "Add items to cart first",
            reviewPickupAddress: "Review pickup address"
        },
        tracking: {
            confirmPickup: "Confirm Pickup",
            shareInstruction: "Share your location to request a collector.",
            nearby: "Collector is nearby",
            onTheWay: "Collector is on the way",
            lessThanMinute: "Less than a minute",
            mins: "mins",
            noActivePickup: "No active pickup yet",
            noActivePickupDesc: "Add recyclable items to your cart, then request a pickup to share your location with nearby collectors.",
            backToCart: "Back to cart",
            pickupRequestSent: "Pickup request sent",
            waitingCollectorDesc: "Waiting for a collector to accept your request. We will update this screen as soon as someone is assigned.",
            searchingCollectors: "Searching nearby collectors",
            locationShared: "Your pickup location is already shared.",
            assignedCollector: "Assigned collector",
            verifiedPickup: "Verified recycling pickup"
        },
        auth: {
            selectRole: "Select your role to continue",
            signingInAs: "Signing in as",
            roles: {
                contributor: "Contributor",
                collector: "Collector",
                admin: "Admin"
            }
        },
        onboarding: {
            slide1: {
                title: "Turn Trash into Cash",
                desc: "Use our AI scanner to identify recyclables instantly. Don't throw it away—recycle it and earn rewards."
            },
            slide2: {
                title: "We Come to You",
                desc: "No more heavy lifting. Schedule a pickup, and our collectors will pick up your recyclables right from your doorstep."
            },
            slide3: {
                title: "Make a Real Impact",
                desc: "Track your carbon footprint and compete on the leaderboard. Saving the planet has never been this rewarding."
            }
        },
        contributorTour: {
            actions: {
                back: "Back",
                next: "Next",
                skip: "Skip",
                done: "Done"
            },
            languageSwitcher: {
                title: "Switch Language",
                desc: "Change the app language to your preference (English, Chinese, or Malay) at any time."
            },
            profileAvatar: {
                title: "User Profile",
                desc: "Tap your avatar to view your profile details, settings, and manage your account."
            },
            impactCard: {
                title: "Environmental Impact",
                desc: "View your total earned points, estimated saved CO2, and total recycled weight."
            },
            startScan: {
                title: "Start with a scan",
                desc: "Use the scanner to identify recyclable items and estimate your points before pickup.",
                guestDesc: "You can explore the scanner as a guest, but signing in is required to save items and earn rewards."
            },
            manualAdd: {
                title: "Add items manually",
                desc: "Use manual add when the camera is not available or an item needs a quick entry."
            },
            location: {
                title: "Check location readiness",
                desc: "Pickup requests use your current location so collectors know where to go."
            },
            recycleNow: {
                title: "Recycling Guide",
                desc: "Browse categories to check what items are accepted and learn sorting tips."
            },
            recentActivity: {
                title: "Recent Activity",
                desc: "Keep track of your past collection requests, verified weights, and earned points here."
            },
            dailyTip: {
                title: "Daily Eco-Tip",
                desc: "Read dynamic AI-powered tips daily to learn new eco-friendly habits."
            },
            camera: {
                title: "Scan from anywhere",
                desc: "The center camera button is the fastest way to add another recyclable item.",
                guestDesc: "Guests can preview the flow, then sign in when they are ready to save scans and request pickup."
            },
            stationsTab: {
                title: "Pickup Tracking",
                desc: "Use this tab to track your pickup request and see when a collector accepts or arrives."
            },
            cart: {
                title: "Review your cart",
                desc: "Your scanned and manual items collect here before you request a pickup."
            },
            profile: {
                title: "Track your impact",
                desc: "Open your profile to review rewards, settings, language, and support options."
            },
            ecobot: {
                title: "Ask EcoBot",
                desc: "EcoBot can help you scan, open your cart, check your profile, or understand recycling steps."
            }
        },
        guide: {
            plastic: {
                title: "Plastic",
                dos: ['PET Bottles (cleaned)', 'Hard Plastic Containers', 'Milk Jugs'],
                donts: ['Plastic Wrappers/Bags', 'Styrofoam', 'Dirty/Oily Containers', 'Straws & Cutlery']
            },
            glass: {
                title: "Glass",
                dos: ['Glass Bottles (any color)', 'Jars (jam, sauce)', 'Cosmetic Bottles'],
                donts: ['Broken Glass', 'Lightbulbs', 'Mirrors', 'Ceramics/Pyrex']
            },
            aluminium: {
                title: "Aluminium",
                dos: ['Drink Cans', 'Clean Foil', 'Food Tins'],
                donts: ['Dirty/Greasy Foil', 'Aerosol Cans (if hazardous)', 'Scrap Metal with plastic parts']
            },
            paper: {
                title: "Paper",
                dos: ['Newspapers & Magazines', 'Cardboard Boxes (flattened)', 'Office Paper'],
                donts: ['Pizza Boxes (greasy)', 'Tissues/Napkins', 'Wax-coated cups', 'Shredded paper (confetti)']
            }
        },
        collector: {
            startNav: "Start Navigation",
            chooseNav: "Choose Navigation App",
            searchNow: "Find Jobs",
            verifyCollection: "Verify Collection",
            enterWeight: "Enter Weight",
            noJobs: "No jobs nearby",
            noContributor: "No contributors found",
            atPickup: "At pickup",
            stopLabel: "Stop",
            call: "Call",
            chatAction: "Chat",
            navigateAgain: "Navigate",
            noPhone: "No phone number is available for this pickup.",
            dialError: "Could not open the phone app.",
            noMaterials: "No materials listed",
            weigh: "Weigh items",
            problem: "Pickup issue",
            absent: "Nobody here",
            unreachable: "No response",
            localIssue: "Saved on this device. The pickup stays assigned to you.",
            clearIssue: "Resolved",
            contactHelp: "Try calling, messaging or checking the location. Choose a reason to save a note on this device.",
            pickupName: "Contributor",
            testContact: "Route test points have no contact account.",
            commission: "Est. commission",
            impact: "CO₂ saved",
            invalidKg: "Enter a valid weight greater than zero.",
            previewOnly: "Preview only. This test stop cannot submit a weight.",
            sendWeight: "Send for confirmation",
            submitting: "Sending weight…",
            cancelling: "Cancelling…",
            rejected: "Weight declined. Weigh again and enter the new value.",
            submitFailed: "Submission not verified. Check your connection and retry.",
            cancelFailed: "Cancellation not verified. The request is still being checked.",
            existingWeight: "A request is already pending. The original weight is shown.",
            setupRequired: "The pickup service needs an update. Contact the administrator.",
            retrySend: "Retry submission",
            retryCancel: "Retry cancellation",
            weightReceived: "Submitted weight",
            testStop: "Route test stop",
            testStopExplanation: "This stop has no Contributor account to confirm a weight. To test settlement, use a pickup requested by a signed-in Contributor.",
            waitingConfirmation: "Waiting for Contributor to confirm...",
            checkApp: "Ask them to check their app.",
            cancelRequest: "Cancel Request"
        },
        common: {
            cancel: "Cancel",
            close: "Close",
            error: "Error",
            success: "Success",
            loading: "Loading...",
            tip: "Tip",
            itemName: "Item Name",
            itemNameExample: "e.g. Coca-Cola Bottle",
            selectMaterial: "Select Material"
        },
        earnings: {
            title: "Earnings",
            balance: "Wallet Balance",
            withdraw: "Withdraw",
            withdrawFeatureSoon: "Withdrawal feature coming soon!",
            noEarnings: "No earnings yet",
            recentActivity: "Recent Activity"
        },
        inbox: {
            title: "Inbox",
            noMessages: "No messages yet"
        },
        tabs: {
            home: "Home",
            earnings: "Earnings",
            inbox: "Inbox",
            account: "Account",
            stations: "Pickup",
            store: "Store"
        },
        chat: {
            title: "Chat with Driver",
            placeholder: "Type a message..."
        },
        ecobot: {
            subtitle: "Recycle Go assistant - Gemini",
            thinking: "Thinking",
            collectorCommands: "Collector commands",
            helpfulShortcuts: "Helpful shortcuts",
            collectorPlaceholder: "Ask about route, arrival, or weight...",
            contributorPlaceholder: "Ask e.g. 'Is foil recyclable?'",
            welcomeCollector: "Hi, I'm your Recycle Go assistant. I can help with route mode, arrival steps, weight verification, and collection questions.",
            welcomeContributor: "Hi, I'm your Recycle Go assistant. Ask me what is recyclable, how to prepare items, or tell me to open the scanner.",
            processingVoice: "Processing voice command...",
            voiceUnderstandFailed: "Sorry, I couldn't understand that.",
            aiBusy: "AI is busy. Please wait {seconds} seconds before the next command.",
            oops: "Oops. {message}",
            connectionTrouble: "I'm having trouble connecting.",
            microphonePermission: "Microphone permission is needed for voice commands.",
            voiceCommandFailed: "Voice command failed. Please try typing your request instead.",
            aiAssistantBusy: "The AI assistant is busy right now. App shortcuts like scanner, cart, tracking, and route actions still work. Please try the question again in a few seconds.",
            done: "Done.",
            assistantConnectionTrouble: "Sorry, I'm having trouble connecting to the assistant.",
            quick: {
                fastRoute: "Fast route",
                greenRoute: "Green route",
                arrived: "Arrived",
                weightHelp: "Weight help",
                scanItem: "Scan item",
                cart: "Cart",
                prepareItems: "Prepare items",
                trackPickup: "Track pickup"
            },
            prompts: {
                fastRoute: "Optimize my route for fastest pickup sequence.",
                greenRoute: "Optimize my route using green eco mode.",
                arrived: "I have arrived at the pickup location.",
                weightHelp: "How do I verify weight during collection?",
                scanItem: "Open my scanner so I can scan a recyclable item.",
                cart: "Open my cart and explain what happens before pickup.",
                prepareItems: "How should I prepare bottles, cans, and paper before collection?",
                trackPickup: "Track my collector and explain the pickup status."
            },
            localReplies: {
                scan: "Opening the scanner. Take a clear photo of one recyclable item.",
                cart: "Opening your cart. Review items before requesting collection.",
                track: "Opening pickup tracking so you can follow the collector status.",
                fastRoute: "Fast route selected. I will optimize the pickup sequence for speed.",
                greenRoute: "Green route selected. I will optimize the route for lower travel impact.",
                arrived: "Checking your GPS position before confirming arrival at the pickup."
            },
            suggestions: {
                recyclePizza: "Can I recycle pizza boxes?",
                openScanner: "Open my scanner",
                earnMore: "How to earn more points?",
                trackCollector: "Track my collector",
                eWaste: "Is electronic waste accepted?",
                cleanContainers: "How should I clean containers?",
                optimizeRoute: "Optimize my route",
                greenRoute: "Use green route",
                arrived: "I have arrived",
                earnings: "Show my earnings",
                beforeCollection: "What should I check before collection?",
                verifyWeight: "How do I verify weight?"
            }
        }
    },
    zh: {
        home: {
            welcome: "欢迎",
            points: "积分",
            savedCO2: "减少的碳排放",
            recycled: "已回收",
            recentActivity: "最近活动",
            dailyTip: "每日环保小贴士",
            noActivity: "最近没有回收记录",
            kgRecycled: "公斤 已回收",
            viewDetails: "查看详情",
            itemsRecycled: "回收物品",
            close: "关闭",
            goodMorning: "早上好，",
            goodAfternoon: "下午好，",
            environmentalImpact: "环境影响",
            thisMonth: "本月",
            recycleNow: "立即回收",
            recycleGuideDesc: "在发送上门回收请求前，先查看可接受的材料。",
            viewAll: "查看全部",
            noProcessingActivity: "无近期处理活动。",
            startFirstScan: "开始您的第一次扫描",
            startFirstScanDesc: "扫描可回收物品以追踪您的环保贡献",
            cantScan: "无法扫描？手动添加",
            addManualItem: "手动添加物品",
            manualAdd: "手动添加",
            locationReady: "位置已就绪",
            locationPending: "正在获取位置",
            lifetimeContribution: "累计贡献",
            kgRecycledLabel: "已回收公斤",
            readyAnotherPickup: "准备好再次回收了吗？",
            readyAnotherPickupDesc: "扫描或手动添加可回收物，然后请求回收员上门。",
            recycledActivityTitle: "已回收 {weight} 公斤",
            pointsEarnedShort: "+{points} 分",
            noPickupsYet: "暂无回收记录",
            noPickupsDesc: "回收员验证重量后，已完成的回收记录会显示在这里。",
            defaultDailyTip: "回收前清洗塑料容器可以避免污染，并帮助处理过程节省能源。",
            ecoExplanation: "优先选择距离、上坡和行驶时间综合较低的收集顺序。能耗为相对评分，并非实测油耗或排放。"
        },
        collector: {
            startNav: "开始导航",
            chooseNav: "选择导航应用",
            searchNow: "寻找工作",
            verifyCollection: "验证回收",
            enterWeight: "输入重量",
            noJobs: "附近没有工作",
            noContributor: "未找到贡献者",
            atPickup: "已到达取件点",
            stopLabel: "站点",
            call: "电话",
            chatAction: "聊天",
            navigateAgain: "重新导航",
            noPhone: "此订单没有可用的联系电话。",
            dialError: "无法打开电话应用。",
            noMaterials: "未列出物品",
            weigh: "称重",
            problem: "取件异常",
            absent: "对方不在现场",
            unreachable: "无法联系",
            localIssue: "已记录在本机，订单仍由你负责。",
            clearIssue: "已解决",
            contactHelp: "请尝试打电话、发消息或核对位置。选择原因可在本机记录。",
            pickupName: "贡献者",
            testContact: "路线测试点没有可联系的账号。",
            commission: "预计佣金",
            impact: "预计减排",
            invalidKg: "请输入大于零的有效重量。",
            previewOnly: "仅供预览。测试点无法提交重量。",
            sendWeight: "提交确认",
            submitting: "正在提交重量…",
            cancelling: "正在取消…",
            rejected: "对方已拒绝，请重新称重后输入。",
            submitFailed: "提交结果未确定。请检查网络后重试。",
            cancelFailed: "未确认取消成功，仍在核对请求状态。",
            existingWeight: "已有待确认请求，显示的是原先提交的重量。",
            setupRequired: "取件服务需要更新，请联系管理员。",
            retrySend: "重新提交",
            retryCancel: "重新取消",
            weightReceived: "已提交重量",
            testStop: "路线测试点",
            testStopExplanation: "这个测试点没有可确认重量的贡献者账号。要测试结算，请使用已登录的贡献者发起的取件请求。",
            waitingConfirmation: "等待贡献者确认...",
            checkApp: "请让他们查看应用程序。",
            cancelRequest: "取消请求"
        },
        common: {
            cancel: "取消",
            close: "关闭",
            error: "错误",
            success: "成功",
            loading: "加载中...",
            tip: "提示",
            itemName: "物品名称",
            itemNameExample: "例如：可口可乐瓶",
            selectMaterial: "选择材料"
        },
        earnings: {
            title: "收益",
            balance: "钱包余额",
            withdraw: "提现",
            withdrawFeatureSoon: "提现功能即将推出！",
            noEarnings: "暂无收益",
            recentActivity: "最近活动"
        },
        inbox: {
            title: "收件箱",
            noMessages: "暂无消息"
        },
        tabs: {
            home: "首页",
            earnings: "收益",
            inbox: "收件箱",
            account: "账户",
            stations: "取件",
            store: "商店"
        },
        chat: {
            title: "与司机聊天",
            placeholder: "输入消息..."
        },
        ecobot: {
            subtitle: "Recycle Go 助手 - Gemini",
            thinking: "思考中",
            collectorCommands: "回收员指令",
            helpfulShortcuts: "快捷帮助",
            collectorPlaceholder: "询问路线、到达或重量...",
            contributorPlaceholder: "例如：铝箔可以回收吗？",
            welcomeCollector: "你好，我是你的 Recycle Go 助手。我可以帮助你处理路线模式、到达步骤、重量验证和回收问题。",
            welcomeContributor: "你好，我是你的 Recycle Go 助手。你可以问我什么可以回收、如何整理物品，或让我打开扫描器。",
            processingVoice: "正在处理语音指令...",
            voiceUnderstandFailed: "抱歉，我没有听懂。",
            aiBusy: "AI 正忙，请等待 {seconds} 秒后再试。",
            oops: "出错了：{message}",
            connectionTrouble: "我现在连接有问题。",
            microphonePermission: "语音指令需要麦克风权限。",
            voiceCommandFailed: "语音指令失败。请改用文字输入。",
            aiAssistantBusy: "AI 助手现在正忙。扫描器、购物车、追踪和路线等快捷操作仍可使用，请稍后再提问。",
            done: "完成。",
            assistantConnectionTrouble: "抱歉，我暂时无法连接助手。",
            quick: {
                fastRoute: "最快路线",
                greenRoute: "绿色路线",
                arrived: "已到达",
                weightHelp: "重量帮助",
                scanItem: "扫描物品",
                cart: "购物车",
                prepareItems: "整理物品",
                trackPickup: "追踪回收"
            },
            prompts: {
                fastRoute: "请为我优化最快的回收路线顺序。",
                greenRoute: "请使用绿色环保模式优化我的路线。",
                arrived: "我已经到达回收地点。",
                weightHelp: "回收时我要如何验证重量？",
                scanItem: "打开扫描器，让我扫描可回收物。",
                cart: "打开我的购物车，并说明上门回收前会发生什么。",
                prepareItems: "回收前瓶子、罐子和纸张应该如何整理？",
                trackPickup: "追踪我的回收员，并说明当前回收状态。"
            },
            localReplies: {
                scan: "正在打开扫描器。请清楚拍摄一个可回收物。",
                cart: "正在打开购物车。请求回收前请检查物品。",
                track: "正在打开回收追踪，你可以查看回收员状态。",
                fastRoute: "已选择最快路线。我会按速度优化回收顺序。",
                greenRoute: "已选择绿色路线。我会优化路线以降低出行影响。",
                arrived: "正在核对 GPS 位置，靠近回收地点后才能确认到达。"
            },
            suggestions: {
                recyclePizza: "披萨盒可以回收吗？",
                openScanner: "打开扫描器",
                earnMore: "如何获得更多积分？",
                trackCollector: "追踪我的回收员",
                eWaste: "电子废弃物可以回收吗？",
                cleanContainers: "容器应该如何清洗？",
                optimizeRoute: "优化我的路线",
                greenRoute: "使用绿色路线",
                arrived: "我已经到达",
                earnings: "查看我的收益",
                beforeCollection: "回收前我应该检查什么？",
                verifyWeight: "如何验证重量？"
            }
        },
        profile: {
            title: "我的资料",
            level: {
                novice: "环保新手",
                warrior: "环保卫土",
                master: "地球守护者",
                legend: "可持续发展传奇"
            },
            nextLevel: "距离下一级还有 {points} 分",
            settings: "设置",
            darkMode: "深色模式",
            language: "语言",
            support: "帮助与支持",
            replayOnboarding: "重新查看引导",
            logout: "退出登录",
            viewHistory: "交易历史",
            developer: "开发者",
            github: "GitHub",
            email: "电子邮件"
        },
        tips: {
            didYouKnow: "你知道吗？",
            tip1: "回收一个铝罐节省的能量足够让电视运行3小时！",
            tip2: "玻璃可以100%回收，并且可以无限次回收而不损失质量。",
            tip3: "冲洗可回收物可以防止污染，确保它们被回收。",
        },
        materials: {
            plastic: "塑料",
            glass: "玻璃",
            aluminium: "铝罐",
            paper: "纸张"
        },
        status: {
            pending: "处理中",
            confirmed: "已确认"
        },
        actions: {
            accept: "接受",
            decline: "拒绝",
            submitRequest: "提交请求",
            recyclingGuide: "回收指南",
            gotIt: "明白了！",
            doRecycle: "✅ 可回收",
            dontRecycle: "❌ 不可回收",
            addToCart: "加入购物车",
            addMoreItems: "+ 添加更多物品",
            reviewAddress: "确认地址",
            shareLocation: "分享位置",
            confirmCollection: "确认回收",
            grantPermission: "授予权限",
            openSettings: "打开设置",
            signInGoogle: "使用 Google 登录",
            skip: "跳过",
            next: "下一步",
            start: "开始",
            viewCart: "查看购物车",
            confirmCollectPoints: "确认并收集积分",
            incorrectWeight: "重量不正确？",
            requestSent: "请求已发送！",
            waitingForCollector: "正在等待回收员接受...",
            collectionVerified: "回收已验证！",
            youEarnedPoints: "您回收了 {weight} 公斤，赚取了 {points} 积分！",
            error: "错误",
            success: "太棒了！",
            verifyCollection: "验证回收"
        },
        messages: {
            collectorWeighed: "回收员已称重您的物品：",
            waitingForVerification: "请等待回收员验证重量。",
            locationNotFound: "未找到位置",
            waitLocation: "请等待位置检测完成。",
            analysisFailed: "分析失败",
            failAnalyze: "无法分析图片。",
            failConfirm: "无法确认回收。请重试。",
            scrollTip: "向下滚动首页查看最近活动。"
        },
        scanner: {
            instruction: "扫描回收物品",
            permissionRequired: "需要相机权限才能扫描物品。",
            aiRecyclingScanner: "AI 回收扫描器",
            chooseFromGallery: "从相册选择",
            galleryHint: "如果无法使用相机，可使用相册",
            gallery: "相册"
        },
        result: {
            savedCO2: "减少碳排放",
            material: "材质",
            points: "积分"
        },
        cart: {
            title: "我的购物车",
            emptyTitle: "购物车是空的",
            emptyDesc: "请先扫描物品或手动添加，再请求上门回收。",
            startScanning: "开始扫描",
            pickupBasket: "回收篮",
            readyCollection: "可提交回收",
            pickupReady: "可回收",
            items: "物品",
            estimatedPoints: "预计积分",
            co2Saved: "已节省 CO2",
            pointsEach: "{material} - 每件 {points} 分",
            trackActiveRequest: "追踪当前请求",
            addItemsFirst: "请先把物品加入购物车",
            reviewPickupAddress: "确认上门地址"
        },
        tracking: {
            confirmPickup: "确认取件",
            shareInstruction: "分享您的位置以呼叫回收员。",
            nearby: "回收员就在附近",
            onTheWay: "回收员在路上了",
            lessThanMinute: "少于一分钟",
            mins: "分钟",
            noActivePickup: "暂无进行中的上门回收",
            noActivePickupDesc: "请先把可回收物加入购物车，然后请求上门回收，把您的位置分享给附近的回收员。",
            backToCart: "返回购物车",
            pickupRequestSent: "上门回收请求已发送",
            waitingCollectorDesc: "正在等待回收员接受您的请求。有人接单后，我们会立即更新此页面。",
            searchingCollectors: "正在寻找附近回收员",
            locationShared: "您的上门回收位置已分享。",
            assignedCollector: "已分配回收员",
            verifiedPickup: "已认证的回收服务"
        },
        auth: {
            selectRole: "选择您的角色以继续",
            signingInAs: "登录身份",
            roles: {
                contributor: "贡献者",
                collector: "回收员",
                admin: "管理员"
            }
        },
        onboarding: {
            slide1: {
                title: "变废为宝",
                desc: "使用 AI 扫描仪即时识别可回收物。别扔掉——回收它并获得奖励。"
            },
            slide2: {
                title: "上门回收",
                desc: "无需搬运重物。预约上门取件，我们的回收员会在您家门口收取废品。"
            },
            slide3: {
                title: "创造真实影响",
                desc: "追踪您的碳足迹并在排行榜上竞争。保护地球从未如此有回报。"
            }
        },
         contributorTour: {
            actions: {
                back: "返回",
                next: "下一步",
                skip: "跳过",
                done: "完成"
            },
            languageSwitcher: {
                title: "切换语言",
                desc: "随时将应用语言切换为您偏好的语言（英文、中文或马来文）。"
            },
            profileAvatar: {
                title: "个人资料",
                desc: "点击您的头像以查看您的个人资料详情、设置并管理您的账户。"
            },
            impactCard: {
                title: "环境影响",
                desc: "查看您获得的总积分、预估减少的二氧化碳排放量以及总回收重量。"
            },
            startScan: {
                title: "从扫描开始",
                desc: "使用扫描器识别可回收物，并在预约回收前预估积分。",
                guestDesc: "访客可以体验扫描流程，但需要登录才能保存物品并获得奖励。"
            },
            manualAdd: {
                title: "手动添加物品",
                desc: "当无法使用相机，或需要快速录入物品时，可以手动添加。"
            },
            location: {
                title: "检查位置状态",
                desc: "上门回收会使用您的当前位置，方便回收员找到您。"
            },
            recycleNow: {
                title: "回收指南",
                desc: "浏览分类以检查接受的回收物品并了解分类技巧。"
            },
            recentActivity: {
                title: "最近活动",
                desc: "在此处记录您过去的回收预约、经核实的重量以及赚取的积分。"
            },
            dailyTip: {
                title: "每日环保小贴士",
                desc: "每日阅读由 AI 生成的动态小贴士，学习新的环保习惯。"
            },
            camera: {
                title: "随时扫描",
                desc: "中间的相机按钮是添加可回收物最快的方式。",
                guestDesc: "访客可以预览流程，准备好保存扫描和预约回收时再登录。"
            },
            stationsTab: {
                title: "上门回收追踪",
                desc: "在这里追踪您的上门回收请求，查看回收员是否已接单或正在前来。"
            },
            cart: {
                title: "查看购物车",
                desc: "扫描和手动添加的物品会先放在这里，然后再预约回收。"
            },
            profile: {
                title: "追踪环保贡献",
                desc: "打开个人资料可查看奖励、设置、语言和支持选项。"
            },
            ecobot: {
                title: "询问 EcoBot",
                desc: "EcoBot 可帮助您扫描、打开购物车、查看个人资料，或了解回收步骤。"
            }
        },
        guide: {
            plastic: {
                title: "塑料",
                dos: ['PET 瓶 (清洗干净)', '硬塑料容器', '牛奶壶'],
                donts: ['塑料包装/袋子', '保丽龙', '脏/油腻的容器', '吸管和餐具']
            },
            glass: {
                title: "玻璃",
                dos: ['玻璃瓶 (任何颜色)', '罐子 (果酱, 酱料)', '化妆品瓶'],
                donts: ['碎玻璃', '灯泡', '镜子', '陶瓷/耐热玻璃']
            },
            aluminium: {
                title: "铝制品",
                dos: ['饮料罐', '干净的铝箔', '食品罐头'],
                donts: ['脏/油腻的铝箔', '喷雾罐 (如有害)', '带有塑料部件的废金属']
            },
            paper: {
                title: "纸张",
                dos: ['报纸和杂志', '纸箱 (压扁)', '办公用纸'],
                donts: ['披萨盒 (油腻)', '面纸/餐巾', '涂蜡杯', '碎纸 (纸屑)']
            }
        }
    },
    ms: {
        home: {
            welcome: "Selamat Datang",
            points: "MATA",
            savedCO2: "CO2 DIJIMATKAN",
            recycled: "DIKITAR SEMULA",
            recentActivity: "Aktiviti Terkini",
            dailyTip: "Tip Eco Harian",
            noActivity: "Tiada aktiviti kitar semula baru-baru ini",
            kgRecycled: "kg Dikitar Semula",
            viewDetails: "Lihat Butiran",
            itemsRecycled: "Barang Dikitar Semula",
            close: "Tutup",
            goodMorning: "Selamat Pagi,",
            goodAfternoon: "Selamat Petang,",
            environmentalImpact: "KESAN ALAM SEKITAR",
            thisMonth: "Bulan Ini",
            recycleNow: "Kitar Semula Sekarang",
            recycleGuideDesc: "Semak bahan yang diterima sebelum menghantar permintaan kutipan.",
            viewAll: "Lihat Semua",
            noProcessingActivity: "Tiada aktiviti pemprosesan terkini.",
            startFirstScan: "Mulakan Imbasan Pertama Anda",
            startFirstScanDesc: "Imbas barang kitar semula untuk menjejak impak anda",
            cantScan: "Tidak boleh imbas? Tambah secara manual",
            addManualItem: "Tambah Barang Secara Manual",
            manualAdd: "Tambah manual",
            locationReady: "Lokasi sedia",
            locationPending: "Lokasi belum sedia",
            lifetimeContribution: "SUMBANGAN SEPANJANG MASA",
            kgRecycledLabel: "KG DIKITAR SEMULA",
            readyAnotherPickup: "Sedia untuk kutipan lagi?",
            readyAnotherPickupDesc: "Imbas atau tambah barang kitar semula, kemudian minta pengutip.",
            recycledActivityTitle: "{weight}kg Dikitar Semula",
            pointsEarnedShort: "+{points} mata",
            noPickupsYet: "Tiada kutipan lagi",
            noPickupsDesc: "Kutipan yang selesai akan muncul di sini selepas pengutip mengesahkan berat.",
            defaultDailyTip: "Membilas bekas plastik sebelum dikitar semula mengelakkan pencemaran dan membantu menjimatkan tenaga semasa pemprosesan。",
            ecoExplanation: "Mengutamakan susunan hentian dengan jarak, pendakian dan masa perjalanan yang lebih rendah. Skor tenaga ialah anggaran relatif, bukan ukuran sebenar bahan api atau pelepasan."
        },
        collector: {
            startNav: "Mulakan Navigasi",
            chooseNav: "Pilih Aplikasi Navigasi",
            searchNow: "Cari Kerja",
            verifyCollection: "Sahkan Kutipan",
            enterWeight: "Masukkan Berat",
            noJobs: "Tiada kerja berdekatan",
            noContributor: "Tiada penyumbang ditemui",
            atPickup: "Di lokasi kutipan",
            stopLabel: "Hentian",
            call: "Telefon",
            chatAction: "Sembang",
            navigateAgain: "Navigasi",
            noPhone: "Tiada nombor telefon untuk kutipan ini.",
            dialError: "Aplikasi telefon tidak dapat dibuka.",
            noMaterials: "Tiada bahan disenaraikan",
            weigh: "Timbang barang",
            problem: "Masalah kutipan",
            absent: "Tiada orang di sini",
            unreachable: "Tidak dapat dihubungi",
            localIssue: "Disimpan pada peranti ini. Kutipan masih di bawah jagaan anda.",
            clearIssue: "Selesai",
            contactHelp: "Cuba telefon, hantar mesej atau semak lokasi. Pilih sebab untuk menyimpan catatan pada peranti ini.",
            pickupName: "Penyumbang",
            testContact: "Hentian ujian tiada akaun untuk dihubungi.",
            commission: "Anggaran komisen",
            impact: "Penjimatan CO₂",
            invalidKg: "Masukkan berat sah melebihi sifar.",
            previewOnly: "Pratonton sahaja. Berat tidak boleh dihantar di hentian ujian.",
            sendWeight: "Hantar untuk pengesahan",
            submitting: "Menghantar berat…",
            cancelling: "Membatalkan…",
            rejected: "Berat ditolak. Timbang semula dan masukkan berat baharu.",
            submitFailed: "Penghantaran belum disahkan. Semak sambungan dan cuba lagi.",
            cancelFailed: "Pembatalan belum disahkan. Status masih disemak.",
            existingWeight: "Permintaan masih menunggu. Berat asal dipaparkan.",
            setupRequired: "Perkhidmatan kutipan perlu dikemas kini. Hubungi pentadbir.",
            retrySend: "Cuba hantar lagi",
            retryCancel: "Cuba batal lagi",
            weightReceived: "Berat dihantar",
            testStop: "Hentian ujian laluan",
            testStopExplanation: "Hentian ini tiada akaun Penyumbang untuk mengesahkan berat. Untuk menguji bayaran, gunakan permintaan daripada Penyumbang yang telah log masuk.",
            waitingConfirmation: "Menunggu Penyumbang sahkan...",
            checkApp: "Minta mereka semak aplikasi.",
            cancelRequest: "Batal Permintaan"
        },
        common: {
            cancel: "Batal",
            close: "Tutup",
            error: "Ralat",
            success: "Berjaya",
            loading: "Memuatkan...",
            tip: "Tip",
            itemName: "Nama Barang",
            itemNameExample: "cth. Botol Coca-Cola",
            selectMaterial: "Pilih Bahan"
        },
        earnings: {
            title: "Pendapatan",
            balance: "Baki Dompet",
            withdraw: "Pengeluaran",
            withdrawFeatureSoon: "Ciri pengeluaran akan datang tidak lama lagi!",
            noEarnings: "Tiada pendapatan lagi",
            recentActivity: "Aktiviti Terkini"
        },
        inbox: {
            title: "Peti Masuk",
            noMessages: "Tiada mesej lagi"
        },
        tabs: {
            home: "Utama",
            earnings: "Pendapatan",
            inbox: "Peti Masuk",
            account: "Akaun",
            stations: "Kutipan",
            store: "Kedai"
        },
        chat: {
            title: "Sembang dengan Pemandu",
            placeholder: "Taip mesej..."
        },
        ecobot: {
            subtitle: "Pembantu Recycle Go - Gemini",
            thinking: "Sedang berfikir",
            collectorCommands: "Arahan pengutip",
            helpfulShortcuts: "Pintasan berguna",
            collectorPlaceholder: "Tanya tentang laluan, ketibaan, atau berat...",
            contributorPlaceholder: "Tanya cth. 'Adakah foil boleh dikitar semula?'",
            welcomeCollector: "Hai, saya pembantu Recycle Go anda. Saya boleh bantu dengan mod laluan, langkah ketibaan, pengesahan berat dan soalan kutipan.",
            welcomeContributor: "Hai, saya pembantu Recycle Go anda. Tanya saya apa yang boleh dikitar semula, cara menyediakan barang, atau minta saya buka pengimbas.",
            processingVoice: "Memproses arahan suara...",
            voiceUnderstandFailed: "Maaf, saya tidak faham.",
            aiBusy: "AI sedang sibuk. Sila tunggu {seconds} saat sebelum arahan seterusnya.",
            oops: "Oops. {message}",
            connectionTrouble: "Saya menghadapi masalah sambungan.",
            microphonePermission: "Kebenaran mikrofon diperlukan untuk arahan suara.",
            voiceCommandFailed: "Arahan suara gagal. Sila cuba taip permintaan anda.",
            aiAssistantBusy: "Pembantu AI sedang sibuk sekarang. Pintasan seperti pengimbas, troli, penjejakan dan tindakan laluan masih boleh digunakan. Sila cuba soalan itu semula sebentar lagi.",
            done: "Selesai.",
            assistantConnectionTrouble: "Maaf, saya menghadapi masalah menyambung kepada pembantu.",
            quick: {
                fastRoute: "Laluan pantas",
                greenRoute: "Laluan hijau",
                arrived: "Tiba",
                weightHelp: "Bantuan berat",
                scanItem: "Imbas barang",
                cart: "Troli",
                prepareItems: "Sediakan barang",
                trackPickup: "Jejak kutipan"
            },
            prompts: {
                fastRoute: "Optimumkan laluan saya untuk urutan kutipan terpantas.",
                greenRoute: "Optimumkan laluan saya menggunakan mod hijau.",
                arrived: "Saya telah tiba di lokasi kutipan.",
                weightHelp: "Bagaimana saya mengesahkan berat semasa kutipan?",
                scanItem: "Buka pengimbas supaya saya boleh imbas barang kitar semula.",
                cart: "Buka troli saya dan terangkan apa yang berlaku sebelum kutipan.",
                prepareItems: "Bagaimana saya perlu menyediakan botol, tin dan kertas sebelum kutipan?",
                trackPickup: "Jejak pengutip saya dan terangkan status kutipan."
            },
            localReplies: {
                scan: "Membuka pengimbas. Ambil gambar jelas satu barang kitar semula.",
                cart: "Membuka troli anda. Semak barang sebelum meminta kutipan.",
                track: "Membuka penjejakan kutipan supaya anda boleh melihat status pengutip.",
                fastRoute: "Laluan pantas dipilih. Saya akan optimumkan urutan kutipan untuk kelajuan.",
                greenRoute: "Laluan hijau dipilih. Saya akan optimumkan laluan untuk kesan perjalanan yang lebih rendah.",
                arrived: "Menyemak lokasi GPS anda sebelum mengesahkan ketibaan di lokasi kutipan."
            },
            suggestions: {
                recyclePizza: "Bolehkah kotak pizza dikitar semula?",
                openScanner: "Buka pengimbas saya",
                earnMore: "Bagaimana untuk dapat lebih mata?",
                trackCollector: "Jejak pengutip saya",
                eWaste: "Adakah e-sisa diterima?",
                cleanContainers: "Bagaimana saya perlu bersihkan bekas?",
                optimizeRoute: "Optimumkan laluan saya",
                greenRoute: "Gunakan laluan hijau",
                arrived: "Saya telah tiba",
                earnings: "Tunjuk pendapatan saya",
                beforeCollection: "Apa yang perlu saya semak sebelum kutipan?",
                verifyWeight: "Bagaimana saya mengesahkan berat?"
            }
        },
        profile: {
            title: "Profil Saya",
            level: {
                novice: "Pemula Eco",
                warrior: "Pejuang Eco",
                master: "Penjaga Bumi",
                legend: "Lagenda Kelestarian"
            },
            nextLevel: "{points} mata ke tahap seterusnya",
            settings: "Tetapan",
            darkMode: "Mod Gelap",
            language: "Bahasa",
            support: "Bantuan & Sokongan",
            replayOnboarding: "Main semula onboarding",
            logout: "Log Keluar",
            viewHistory: "Sejarah Transaksi",
            developer: "Pembangun",
            github: "GitHub",
            email: "Emel"
        },
        tips: {
            didYouKnow: "Tahukah Anda?",
            tip1: "Mengitar semula satu tin aluminium menjimatkan tenaga untuk menghidupkan TV selama 3 jam!",
            tip2: "Kaca boleh dikitar semula 100% tanpa kehilangan kualiti.",
            tip3: "Membilas barang kitar semula mengelakkan pencemaran dan memastikan ia dikitar semula.",
        },
        materials: {
            plastic: "Plastik",
            glass: "Kaca",
            aluminium: "Aluminium",
            paper: "Kertas"
        },
        status: {
            pending: "MENUNGGU",
            confirmed: "DISAHKAN"
        },
        actions: {
            accept: "Terima",
            decline: "Tolak",
            submitRequest: "Hantar Permintaan",
            recyclingGuide: "Panduan Kitar Semula",
            gotIt: "Faham!",
            doRecycle: "✅ Boleh Kitar Semula",
            dontRecycle: "❌ Tidak Boleh",
            addToCart: "Tambah ke Troli",
            addMoreItems: "+ Tambah Barang",
            reviewAddress: "Semak Alamat",
            shareLocation: "Kongsi Lokasi",
            confirmCollection: "Sahkan Kutipan",
            grantPermission: "Beri Kebenaran",
            openSettings: "Buka Tetapan",
            signInGoogle: "Log masuk dengan Google",
            skip: "Langkau",
            next: "Seterusnya",
            start: "Mula",
            viewCart: "Lihat troli anda",
            confirmCollectPoints: "Sahkan & Kumpul Mata",
            incorrectWeight: "Berat Salah?",
            requestSent: "Permintaan Dihantar!",
            waitingForCollector: "Menunggu pengutip untuk menerima...",
            collectionVerified: "Kutipan Disahkan!",
            youEarnedPoints: "Anda memperoleh {points} mata untuk kitar semula {weight}kg!",
            error: "Ralat",
            success: "Hebat!",
            verifyCollection: "Sahkan Kutipan"
        },
        messages: {
            collectorWeighed: "Pengutip telah menimbang barang anda:",
            waitingForVerification: "Sila tunggu pengutip mengesahkan berat.",
            locationNotFound: "Lokasi tidak dijumpai",
            waitLocation: "Sila tunggu lokasi anda dikesan.",
            analysisFailed: "Analisis gagal",
            failAnalyze: "Gagal menganalisis imej.",
            failConfirm: "Gagal mengesahkan kutipan. Sila cuba lagi.",
            scrollTip: "Tatal ke bawah di Utama untuk melihat Aktiviti Terkini."
        },
        scanner: {
            instruction: "Imbas barang kitar semula",
            permissionRequired: "Kebenaran kamera diperlukan untuk mengimbas.",
            aiRecyclingScanner: "Pengimbas kitar semula AI",
            chooseFromGallery: "Pilih daripada galeri",
            galleryHint: "Gunakan galeri jika kamera tidak tersedia",
            gallery: "Galeri"
        },
        result: {
            savedCO2: "CO₂ DIJIMATKAN",
            material: "BAHAN",
            points: "MATA"
        },
        cart: {
            title: "Troli Saya",
            emptyTitle: "Troli anda kosong",
            emptyDesc: "Imbas barang atau tambah secara manual sebelum meminta kutipan.",
            startScanning: "Mula imbas",
            pickupBasket: "BAKUL KUTIPAN",
            readyCollection: "Sedia untuk kutipan",
            pickupReady: "Kutipan sedia",
            items: "Barang",
            estimatedPoints: "Anggaran mata",
            co2Saved: "CO2 dijimatkan",
            pointsEach: "{material} - {points} mata setiap satu",
            trackActiveRequest: "Jejak Permintaan Aktif",
            addItemsFirst: "Tambah barang ke troli dahulu",
            reviewPickupAddress: "Semak alamat kutipan"
        },
        tracking: {
            confirmPickup: "Sahkan Pengambilan",
            shareInstruction: "Kongsi lokasi anda untuk meminta pengutip.",
            nearby: "Pengutip berada berdekatan",
            onTheWay: "Pengutip dalam perjalanan",
            lessThanMinute: "Kurang dari seminit",
            mins: "minit",
            noActivePickup: "Tiada kutipan aktif lagi",
            noActivePickupDesc: "Tambah barang kitar semula ke troli anda, kemudian minta kutipan untuk berkongsi lokasi dengan pengutip berdekatan.",
            backToCart: "Kembali ke troli",
            pickupRequestSent: "Permintaan kutipan dihantar",
            waitingCollectorDesc: "Menunggu pengutip menerima permintaan anda. Skrin ini akan dikemas kini sebaik sahaja seseorang ditugaskan.",
            searchingCollectors: "Mencari pengutip berdekatan",
            locationShared: "Lokasi kutipan anda sudah dikongsi.",
            assignedCollector: "Pengutip ditugaskan",
            verifiedPickup: "Kutipan kitar semula disahkan"
        },
        auth: {
            selectRole: "Pilih peranan anda untuk teruskan",
            signingInAs: "Melog masuk sebagai",
            roles: {
                contributor: "Penyumbang",
                collector: "Pengutip",
                admin: "Pentadbir"
            }
        },
        onboarding: {
            slide1: {
                title: "Tukar Sampah Jadi Tunai",
                desc: "Gunakan pengimbas AI kami untuk kenal pasti barang kitar semula. Jangan buang—kitar semula dan dapatkan ganjaran."
            },
            slide2: {
                title: "Kami Datang Ke Pintu Anda",
                desc: "Tiada lagi angkat berat. Jadualkan kutipan, dan pengutip kami akan ambil barang kitar semula anda dari rumah."
            },
            slide3: {
                title: "Buat Impak Sebenar",
                desc: "Jejak jejak karbon anda dan bersaing di papan pendahulu. Menyelamatkan bumi kini lebih berbaloi."
            }
        },
        contributorTour: {
            actions: {
                back: "Kembali",
                next: "Seterusnya",
                skip: "Langkau",
                done: "Selesai"
            },
            languageSwitcher: {
                title: "Tukar Bahasa",
                desc: "Tukar bahasa aplikasi mengikut pilihan anda (Inggeris, Cina, atau Melayu) pada bila-bila masa."
            },
            profileAvatar: {
                title: "Profil Pengguna",
                desc: "Ketik avatar anda untuk melihat butiran profil pengguna, tetapan, dan mengurus akaun anda."
            },
            impactCard: {
                title: "Impak Alam Sekitar",
                desc: "Lihat jumlah mata ganjaran anda, anggaran CO2 yang dijimatkan, dan jumlah berat kitar semula."
            },
            startScan: {
                title: "Mulakan dengan imbasan",
                desc: "Gunakan pengimbas untuk kenal pasti barang kitar semula dan anggar mata sebelum kutipan.",
                guestDesc: "Tetamu boleh mencuba pengimbas, tetapi perlu log masuk untuk menyimpan barang dan mendapat ganjaran."
            },
            manualAdd: {
                title: "Tambah barang manual",
                desc: "Gunakan tambah manual apabila kamera tidak tersedia atau barang perlu dimasukkan dengan cepat."
            },
            location: {
                title: "Semak status lokasi",
                desc: "Permintaan kutipan menggunakan lokasi semasa supaya pengutip tahu ke mana perlu pergi."
            },
            recycleNow: {
                title: "Panduan Kitar Semula",
                desc: "Layari kategori untuk memeriksa barang yang diterima dan ketahui tips pengasingan."
            },
            recentActivity: {
                title: "Aktiviti Terbaharu",
                desc: "Jejak rekod permintaan kutipan lalu, pengesahan berat, dan mata ganjaran anda di sini."
            },
            dailyTip: {
                title: "Tips Hijau Harian",
                desc: "Baca tips harian berasaskan AI untuk mempelajari tabiat mesra alam yang baharu."
            },
            camera: {
                title: "Imbas dari mana-mana",
                desc: "Butang kamera di tengah ialah cara terpantas untuk tambah barang kitar semula.",
                guestDesc: "Tetamu boleh pratonton aliran ini, kemudian log masuk apabila mahu menyimpan imbasan dan meminta kutipan."
            },
            stationsTab: {
                title: "Jejak Kutipan",
                desc: "Gunakan tab ini untuk menjejak permintaan kutipan dan melihat apabila pengutip menerima atau tiba."
            },
            cart: {
                title: "Semak troli anda",
                desc: "Barang yang diimbas dan ditambah manual dikumpulkan di sini sebelum anda meminta kutipan."
            },
            profile: {
                title: "Jejak impak anda",
                desc: "Buka profil untuk melihat ganjaran, tetapan, bahasa dan pilihan sokongan."
            },
            ecobot: {
                title: "Tanya EcoBot",
                desc: "EcoBot boleh membantu anda mengimbas, membuka troli, melihat profil atau memahami langkah kitar semula."
            }
        },
        guide: {
            plastic: {
                title: "Plastik",
                dos: ['Botol PET (dibersihkan)', 'Bekas Plastik Keras', 'Jag Susu'],
                donts: ['Pembungkus/Beg Plastik', 'Polisterin', 'Bekas Kotor/Berminyak', 'Penyedut & Kutleri']
            },
            glass: {
                title: "Kaca",
                dos: ['Botol Kaca (sebarang warna)', 'Balang (jem, sos)', 'Botol Kosmetik'],
                donts: ['Kaca Pecah', 'Mentol', 'Cermin', 'Seramik/Pyrex']
            },
            aluminium: {
                title: "Aluminium",
                dos: ['Tin Minuman', 'Kerajang Bersih', 'Tin Makanan'],
                donts: ['Kerajang Kotor/Berminyak', 'Tin Aerosol (berbahaya)', 'Sisa Logam dengan bahagian plastik']
            },
            paper: {
                title: "Kertas",
                dos: ['Surat Khabar & Majalah', 'Kotak Kadbod (diratakan)', 'Kertas Pejabat'],
                donts: ['Kotak Pizza (berminyak)', 'Tisu/Napkin', 'Cawan bersalut lilin', 'Kertas hancur']
            }
        }
    }
};
