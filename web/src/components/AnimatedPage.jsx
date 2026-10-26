import React from 'react';
import { motion } from 'framer-motion';

const pageVariants = {
    initial: { opacity: 0, scale: 0.98, x: 20, position: 'absolute', width: '100%', height: '100%', top: 0, left: 0 },
    in: { opacity: 1, scale: 1, x: 0, position: 'relative' },
    out: { opacity: 0, scale: 1.02, x: -20, position: 'absolute', width: '100%', height: '100%', top: 0, left: 0 },
};

const pageTransition = {
    type: "tween",
    ease: "anticipate",
    duration: 0.5
};

const AnimatedPage = ({ children }) => {
    return (
        <motion.div
            initial="initial"
            animate="in"
            exit="out"
            variants={pageVariants}
            transition={pageTransition}
            className="flex-1 flex flex-col h-full overflow-hidden bg-[#F8F9FD]" // Added bg color to prevent transparency issues
        >
            {children}
        </motion.div>
    );
};

export default AnimatedPage;
